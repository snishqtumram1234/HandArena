import { GESTURE, MOVE } from '../config';
import { FINGERS, WRIST, distance, palmSize } from './landmarks';
import type { PowerAction } from '../game/intent';
import type { Point } from './landmarks';

export type Shape = 'fist' | 'point' | 'two' | 'three' | 'open' | 'other';

/** A finger counts as raised above `up`, and as folded again below `down`. */
export interface FingerLimits {
  up: number;
  down: number;
}

/** How far each finger reaches past its middle joint, in palm sizes: index, middle, ring, pinky. */
export function reaches(points: Point[]): number[] {
  const wrist = points[WRIST];
  const palm = palmSize(points);
  return FINGERS.map(([pip, tip]) => (distance(points[tip], wrist) - distance(points[pip], wrist)) / palm);
}

/** Picks the closest gesture. Index and middle decide, because ring and pinky are hard to control. */
export function shapeOf([index, middle, ring, pinky]: boolean[]): Shape {
  if (index && middle && ring) return pinky ? 'open' : 'three';
  if (index) return middle ? 'two' : 'point';
  return middle ? 'other' : 'fist';
}

/** The power hand has no three-finger gesture, so that is an open palm with a lazy pinky. */
export const powerShape = (shape: Shape): Shape => (shape === 'three' ? 'open' : shape);

/** Follows one hand's fingers over time: which are up, and whether the gesture is still changing. */
export class FingerReader {
  up = [false, false, false, false];
  moving = false;
  private last: { reach: number[]; at: number } | null = null;

  constructor(private readonly limits: FingerLimits[]) {}

  /** Pass null when the hand is lost. */
  update(points: Point[] | null, now: number): void {
    if (!points) {
      this.last = null;
      this.moving = false;
      return;
    }
    this.read(reaches(points), now);
  }

  read(reach: number[], now: number): void {
    const { last } = this;
    const longest = Math.max(...reach);
    this.up = reach.map((r, i) => {
      const was = last !== null && this.up[i];
      const share = GESTURE.raisedShare[i] * (was ? GESTURE.keepRaised : 1);
      return r > (was ? this.limits[i].down : this.limits[i].up) && r >= share * longest;
    });
    const seconds = last ? (now - last.at) / 1000 : 0;
    // A raised finger that still stretches, or a folded one that still curls, changes nothing.
    this.moving = seconds > 0 && reach.some((r, i) => {
      const speed = (r - last!.reach[i]) / seconds;
      return (this.up[i] ? -speed : speed) > GESTURE.movingSpeed;
    });
    this.last = { reach, at: now };
  }

  get shape(): Shape {
    return shapeOf(this.up);
  }
}

/** Reports a shape only after it has been seen without a break for its `stableMs`. */
export class StableShape {
  current: Shape | null = null;
  /** When the current shape was first seen. */
  since = 0;
  private candidate: Shape | null = null;
  private candidateSince = 0;

  /** Returns true when the stable shape changes. */
  update(raw: Shape, now: number, moving = false): boolean {
    // An unclear hand is not a new gesture, so the last one goes on.
    if (raw === 'other') {
      this.candidate = null;
      return false;
    }
    if (raw !== this.candidate) {
      this.candidate = raw;
      this.candidateSince = now;
    }
    // A hand that opens or closes passes through one, two and three fingers, so wait until it stops.
    const passing = moving && (raw === 'point' || raw === 'two' || raw === 'three');
    const needed = passing ? GESTURE.movingStableMs : GESTURE.stableMs[raw];
    if (raw === this.current || now - this.candidateSince < needed) return false;
    this.current = raw;
    this.since = this.candidateSince;
    return true;
  }

  reset(): void {
    this.current = null;
    this.candidate = null;
  }
}

/**
 * Turns power hand shapes into actions. A held index finger keeps striking here.
 * Fire and lightning also depend on energy, so `HeldCast` repeats those.
 */
export class PowerHand {
  readonly shape = new StableShape();
  /** 0 to 1 while a fist is held. */
  charge = 0;
  private fistSince: number | null = null;
  /** After a black hole, an open palm does nothing until this time. */
  private ignoreOpenUntil = -Infinity;
  private struckAt = 0;
  /** The shape when the hand was lost, so coming back does not cast again. */
  private lost: { shape: Shape; at: number } | null = null;

  /** Pass null when the hand is lost, and `moving` while the fingers are changing. */
  update(raw: Shape | null, now: number, moving = false): PowerAction | null {
    if (raw === null) {
      if (this.shape.current) this.lost = { shape: this.shape.current, at: now };
      this.shape.reset();
      this.clearFist();
      return null;
    }
    const changed = this.shape.update(raw, now, moving);
    const shape = this.shape.current;

    if (!changed) {
      // Stop charging as soon as the fingers leave the fist, before the new shape is confirmed.
      if (raw === 'fist' && this.fistSince !== null) this.charge = Math.min(1, (now - this.fistSince) / GESTURE.chargeMs);
      // Repeat only while the finger is still up.
      if (shape !== 'point' || raw !== 'point' || now - this.struckAt < GESTURE.strikeRepeatMs) return null;
      return this.strike(now);
    }

    const cameBack = this.lost !== null && this.lost.shape === shape && now - this.lost.at < GESTURE.sameCastMs;
    this.lost = null;
    switch (shape) {
      case 'fist':
        this.fistSince ??= this.shape.since;
        return null;
      case 'open': {
        const charged = this.charge >= 1;
        this.clearFist();
        if (charged) {
          this.ignoreOpenUntil = now + GESTURE.fistReleaseIgnoreMs;
          return 'blackhole';
        }
        return cameBack || now < this.ignoreOpenUntil ? null : 'fire';
      }
      case 'two':
        this.clearFist();
        return cameBack ? null : 'lightning';
      default:
        this.clearFist();
        return this.strike(now);
    }
  }

  private strike(now: number): PowerAction {
    this.struckAt = now;
    return 'strike';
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

/**
 * Turns the move hand's fingers into movement: index walks right, index and middle
 * walk left, three fingers jump, a fist blocks and an open palm stands still. Each
 * goes on until another gesture is shown.
 * Where the hand is does not matter.
 */
export class MoveHand {
  private readonly fingers: FingerReader;
  readonly shape = new StableShape();
  /** The last walk, so a jump can carry it on. */
  private walked: { dir: -1 | 0 | 1; at: number } = { dir: 0, at: -Infinity };
  private jumpedAt = -Infinity;
  private jumpDir: -1 | 0 | 1 = 0;
  private lostJumpAt = -Infinity;

  constructor(limits: FingerLimits[]) {
    this.fingers = new FingerReader(limits);
  }

  /** Pass null when the hand is lost. */
  update(points: Point[] | null, now: number): MoveState {
    this.fingers.update(points, now);
    if (!points) {
      if (this.shape.current === 'three') this.lostJumpAt = now;
      this.shape.reset();
      return { walk: 0, block: false, jump: false };
    }
    const changed = this.shape.update(this.fingers.shape, now, this.fingers.moving);
    switch (this.shape.current) {
      case 'point':
        return this.walk(1, now);
      case 'two':
        return this.walk(-1, now);
      case 'fist':
        return { walk: 0, block: true, jump: false };
      case 'three': {
        const fresh = changed && now - this.lostJumpAt > MOVE.sameJumpMs;
        if (fresh) this.jumpDir = now - this.walked.at <= MOVE.runUpMs ? this.walked.dir : 0;
        const jump = fresh || now - this.jumpedAt >= MOVE.jumpRepeatMs;
        if (jump) this.jumpedAt = now;
        return { walk: this.jumpDir, block: false, jump };
      }
      default:
        return { walk: 0, block: false, jump: false };
    }
  }

  private walk(dir: -1 | 1, now: number): MoveState {
    this.walked = { dir, at: now };
    return { walk: dir, block: false, jump: false };
  }
}
