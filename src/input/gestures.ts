import { GESTURE, MOVE } from '../config';
import { FINGERS, WRIST, distance, palmCenter, palmSize } from './landmarks';
import type { PowerAction } from '../game/intent';
import type { Point } from './landmarks';

export type Shape = 'fist' | 'point' | 'two' | 'open' | 'other';

/** Index, middle, ring, pinky. */
export function extendedFingers(points: Point[]): boolean[] {
  const wrist = points[WRIST];
  const margin = GESTURE.extendedMargin * palmSize(points);
  return FINGERS.map(([pip, tip]) => distance(points[tip], wrist) - distance(points[pip], wrist) > margin);
}

export function classifyShape(points: Point[]): Shape {
  const [index, middle, ring, pinky] = extendedFingers(points);
  if (index && middle && ring && pinky) return 'open';
  if (!index && !middle && !ring && !pinky) return 'fist';
  if (index && !ring && !pinky) return middle ? 'two' : 'point';
  return 'other';
}

/** Reports a shape only after it has been seen without a break for `stableMs`. */
export class StableShape {
  current: Shape | null = null;
  /** When the current shape was first seen. */
  since = 0;
  private candidate: Shape | null = null;
  private candidateSince = 0;

  /** Returns true when the stable shape changes. */
  update(raw: Shape, now: number): boolean {
    if (raw !== this.candidate) {
      this.candidate = raw;
      this.candidateSince = now;
    }
    if (raw === this.current || now - this.candidateSince < GESTURE.stableMs) return false;
    this.current = raw;
    this.since = this.candidateSince;
    return true;
  }

  reset(): void {
    this.current = null;
    this.candidate = null;
  }
}

/** Turns power hand shapes into actions that fire once, when a gesture begins. */
export class PowerHand {
  readonly shape = new StableShape();
  /** 0 to 1 while a fist is held. */
  charge = 0;
  /** Set while a fist is held, and while it is still opening. */
  private fistSince: number | null = null;
  private fistEndedAt = 0;
  private ignoreOpenUntil = -Infinity;

  /** Pass null when the hand is lost. */
  update(raw: Shape | null, now: number): PowerAction | null {
    if (raw === null) {
      this.shape.reset();
      this.clearFist();
      return null;
    }
    const changed = this.shape.update(raw, now);
    const shape = this.shape.current;

    if (shape === 'fist') {
      if (changed) this.fistSince = this.shape.since;
      // Stop charging as soon as the fingers leave the fist, before the new shape is confirmed.
      if (raw === 'fist' && this.fistSince !== null) this.charge = Math.min(1, (now - this.fistSince) / GESTURE.chargeMs);
      return null;
    }

    if (this.fistSince !== null) {
      if (changed && shape === 'other') this.fistEndedAt = now;
      if (shape === 'open') {
        const charged = this.charge >= 1;
        this.clearFist();
        this.ignoreOpenUntil = now + GESTURE.fistReleaseIgnoreMs;
        return charged ? 'blackhole' : null;
      }
      // A half-open hand may still be on its way to an open palm.
      if (shape === 'other' && now - this.fistEndedAt < GESTURE.fistReleaseIgnoreMs) return null;
      this.clearFist();
      this.ignoreOpenUntil = now + GESTURE.fistReleaseIgnoreMs;
    }

    if (!changed) return null;
    if (shape === 'point') return 'strike';
    if (shape === 'two') return 'lightning';
    if (shape === 'open' && now >= this.ignoreOpenUntil) return 'fire';
    return null;
  }

  private clearFist(): void {
    this.fistSince = null;
    this.charge = 0;
  }
}

export interface MoveState {
  /** -1 left, 0 still, 1 right. */
  walk: -1 | 0 | 1;
  block: boolean;
  /** True only on the update where the jump begins. */
  jump: boolean;
}

/** Turns the move hand's position and shape into walk, jump and block. */
export class MoveHand {
  readonly shape = new StableShape();
  neutral: Point | null = null;
  /** Frame width in landmark units (frame heights). */
  frameWidth = 4 / 3;
  /** Smoothed palm centre and size. */
  position: Point | null = null;
  palm = 0;
  private walk: -1 | 0 | 1 = 0;
  private lastUpdate = 0;
  /** Where the hand settled, and since when. */
  private rest: { x: number; y: number; since: number } | null = null;
  private jumpReadyAt = -Infinity;
  private history: Array<{ y: number; at: number }> = [];

  setNeutral(): boolean {
    if (!this.position) return false;
    const room = Math.min(MOVE.edgeRoom * this.palm, MOVE.maxEdgeShare * this.frameWidth);
    const x = Math.min(Math.max(this.position.x, room), this.frameWidth - room);
    this.neutral = { x, y: this.position.y };
    this.walk = 0;
    return true;
  }

  /** Pass null when the hand is lost. */
  update(points: Point[] | null, now: number): MoveState {
    if (!points) {
      this.shape.reset();
      this.position = null;
      this.rest = null;
      this.history = [];
      this.walk = 0;
      return { walk: 0, block: false, jump: false };
    }

    const center = palmCenter(points);
    const size = palmSize(points);
    if (!this.position) {
      if (now - this.lastUpdate > MOVE.forgetNeutralMs) this.neutral = null;
      this.position = center;
      this.palm = size;
    } else {
      const k = 1 - Math.exp(-(now - this.lastUpdate) / MOVE.smoothingMs);
      this.position = {
        x: this.position.x + (center.x - this.position.x) * k,
        y: this.position.y + (center.y - this.position.y) * k,
      };
      this.palm += (size - this.palm) * k;
    }
    this.lastUpdate = now;
    this.shape.update(classifyShape(points), now);

    if (!this.neutral && this.resting(now)) this.setNeutral();
    if (this.neutral) {
      const offset = (this.position.x - this.neutral.x) / this.palm;
      const side = offset < 0 ? -1 : 1;
      const limit = this.walk === side ? MOVE.walkStop : MOVE.walkStart;
      this.walk = Math.abs(offset) > limit ? side : 0;
    }

    return { walk: this.walk, block: this.shape.current === 'fist', jump: this.detectJump(center.y, now) };
  }

  private resting(now: number): boolean {
    const { x, y } = this.position!;
    if (!this.rest || Math.hypot(x - this.rest.x, y - this.rest.y) > MOVE.restRange * this.palm) {
      this.rest = { x, y, since: now };
    }
    return now - this.rest.since >= MOVE.restMs;
  }

  private detectJump(y: number, now: number): boolean {
    this.history = this.history.filter((h) => now - h.at <= MOVE.jumpWindowMs);
    const lowest = this.history.reduce((max, h) => Math.max(max, h.y), y);
    this.history.push({ y, at: now });
    if (now < this.jumpReadyAt || (lowest - y) / this.palm < MOVE.jumpRise) return false;
    this.jumpReadyAt = now + MOVE.jumpCooldownMs;
    this.history = [];
    return true;
  }
}
