import { POWERS } from '../config';
import type { GameEvent } from './events';
import type { PowerAction } from './intent';

export interface Fireball {
  x: number;
  y: number;
  ageMs: number;
}

export interface Bolt {
  /** Where it leaves the hand. It follows the hand during the warning. */
  x: number;
  y: number;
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

/** Moves the powers through the arena. Knows nothing about drawing. */
export class Powers {
  charge = 0;
  fireballs: Fireball[] = [];
  bolts: Bolt[] = [];
  orbs: Orb[] = [];
  /** The caster's hand. */
  hand = { x: 0, y: 0 };
  events: GameEvent[] = [];

  step(action: PowerAction | null, charge: number, hand: { x: number; y: number }, dtMs: number): void {
    const dt = dtMs / 1000;
    this.charge = charge;
    this.hand = hand;

    for (const ball of this.fireballs) {
      ball.x += POWERS.fire.speed * dt;
      ball.ageMs += dtMs;
    }
    this.fireballs = this.fireballs.filter((ball) => {
      if (ball.x < POWERS.endX) return true;
      this.emit('fire-end', POWERS.endX, ball.y);
      return false;
    });

    for (const bolt of this.bolts) {
      bolt.ageMs += dtMs;
      if (!bolt.striking) Object.assign(bolt, hand);
      if (!bolt.striking && bolt.ageMs >= POWERS.lightning.warningMs) {
        bolt.striking = true;
        this.emit('bolt-strike', POWERS.endX, bolt.y);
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

    if (action) this.cast(action);
  }

  private cast(action: PowerAction): void {
    if (action === 'strike') return;
    const { x, y } = this.hand;
    if (action === 'fire') {
      this.fireballs.push({ x, y, ageMs: 0 });
      this.emit('fire-cast', x, y);
    } else if (action === 'lightning') {
      this.bolts.push({ x, y, ageMs: 0, striking: false });
      this.emit('bolt-warning', x, y);
    } else {
      this.orbs.push({ x, y, ageMs: 0, heldMs: null });
      this.emit('orb-release', x, y);
    }
  }

  private emit(type: GameEvent['type'], x: number, y: number): void {
    this.events.push({ type, x, y });
  }
}
