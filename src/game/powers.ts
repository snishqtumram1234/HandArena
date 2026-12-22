import { POWERS } from '../config';
import type { PlayerIntent } from './intent';

export interface Fireball {
  x: number;
  y: number;
}

export interface Bolt {
  ageMs: number;
  /** False during the visible warning. */
  striking: boolean;
}

export interface Orb {
  x: number;
  y: number;
  ageMs: number;
  /** Time since it reached the target, or null while flying. */
  heldMs: number | null;
}

export type PowerEvent = {
  type: 'fire-cast' | 'fire-end' | 'bolt-warning' | 'bolt-strike' | 'orb-release' | 'orb-attach' | 'orb-burst';
  x: number;
  y: number;
};

/** Moves the powers through the arena. Knows nothing about drawing. */
export class Powers {
  charge = 0;
  fireballs: Fireball[] = [];
  bolts: Bolt[] = [];
  orbs: Orb[] = [];
  private events: PowerEvent[] = [];
  private cooldownMs = 0;

  step(intent: PlayerIntent, dtMs: number): void {
    const dt = dtMs / 1000;
    this.charge = intent.charge;
    this.cooldownMs = Math.max(0, this.cooldownMs - dtMs);

    for (const ball of this.fireballs) ball.x += POWERS.fire.speed * dt;
    this.fireballs = this.fireballs.filter((ball) => {
      if (ball.x < POWERS.endX) return true;
      this.emit('fire-end', POWERS.endX, ball.y);
      return false;
    });

    for (const bolt of this.bolts) {
      bolt.ageMs += dtMs;
      if (!bolt.striking && bolt.ageMs >= POWERS.lightning.warningMs) {
        bolt.striking = true;
        this.emit('bolt-strike', POWERS.endX, POWERS.castY);
      }
    }
    this.bolts = this.bolts.filter((b) => b.ageMs < POWERS.lightning.warningMs + POWERS.lightning.strikeMs);

    for (const orb of this.orbs) {
      orb.ageMs += dtMs;
      if (orb.heldMs !== null) {
        orb.heldMs += dtMs;
        continue;
      }
      orb.x = Math.min(POWERS.endX, orb.x + POWERS.blackhole.speed * dt);
      if (orb.x >= POWERS.endX) {
        orb.heldMs = 0;
        this.emit('orb-attach', orb.x, orb.y);
      }
    }
    this.orbs = this.orbs.filter((orb) => {
      if (orb.heldMs === null || orb.heldMs < POWERS.blackhole.holdMs) return true;
      this.emit('orb-burst', orb.x, orb.y);
      return false;
    });

    if (intent.action) this.cast(intent.action);
  }

  /** Returns everything that happened since the last call. */
  takeEvents(): PowerEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }

  private cast(action: NonNullable<PlayerIntent['action']>): void {
    // Strike needs a fighter, which arrives in a later phase.
    if (action === 'strike' || this.cooldownMs > 0) return;
    this.cooldownMs = POWERS.cooldownMs;
    const { castX: x, castY: y } = POWERS;
    if (action === 'fire') {
      this.fireballs.push({ x, y });
      this.emit('fire-cast', x, y);
    } else if (action === 'lightning') {
      this.bolts.push({ ageMs: 0, striking: false });
      this.emit('bolt-warning', x, y);
    } else {
      this.orbs.push({ x, y, ageMs: 0, heldMs: null });
      this.emit('orb-release', x, y);
    }
  }

  private emit(type: PowerEvent['type'], x: number, y: number): void {
    this.events.push({ type, x, y });
  }
}
