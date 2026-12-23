import { ARENA, FIGHTER, POWERS } from '../config';
import type { FighterId, GameEvent } from './events';
import type { Fighter } from './fighter';
import type { PowerAction } from './intent';

export interface Fireball {
  x: number;
  y: number;
  dir: 1 | -1;
  ageMs: number;
}

export interface Bolt {
  /** Where it leaves the hand. It follows the hand during the warning. */
  x: number;
  y: number;
  dir: 1 | -1;
  endX: number;
  ageMs: number;
  /** False during the visible warning. */
  striking: boolean;
}

export interface Orb {
  x: number;
  y: number;
  dir: 1 | -1;
  ageMs: number;
  /** Time since it caught the target, or null while flying. */
  heldMs: number | null;
}

const LEFT = POWERS.edge;
const RIGHT = ARENA.width - POWERS.edge;
/** A held fighter floats this high. */
const HOLD_HEIGHT = 48;

/** One fighter's powers, moving through the arena and hitting the target. */
export class Powers {
  charge = 0;
  fireballs: Fireball[] = [];
  bolts: Bolt[] = [];
  orbs: Orb[] = [];
  /** The caster's hand. */
  hand = { x: 0, y: 0 };
  events: GameEvent[] = [];
  /** Counts fireballs thrown and bolts that struck, so a cast can be followed to its end. */
  finished = 0;
  private dir: 1 | -1 = 1;

  constructor(private readonly id: FighterId = 0) {}

  step(action: PowerAction | null, caster: Fighter, target: Fighter, dtMs: number): void {
    this.charge = caster.charge;
    this.hand = caster.hand;
    this.dir = caster.facing;
    this.fireballs = this.fireballs.filter((ball) => this.moveFireball(ball, target, dtMs));
    this.bolts = this.bolts.filter((bolt) => this.moveBolt(bolt, target, dtMs));
    this.orbs = this.orbs.filter((orb) => this.moveOrb(orb, target, dtMs));
    if (action) this.cast(action, target);
  }

  /** A caster who is hit during the warning loses the bolt. Returns how many were lost. */
  cancelWarnings(): number {
    const before = this.bolts.length;
    this.bolts = this.bolts.filter((bolt) => bolt.striking);
    return before - this.bolts.length;
  }

  clear(): void {
    this.charge = 0;
    this.fireballs = [];
    this.bolts = [];
    this.orbs = [];
  }

  /** These return false when the power is finished. */

  private moveFireball(ball: Fireball, target: Fighter, dtMs: number): boolean {
    ball.x += (ball.dir * POWERS.fire.speed * dtMs) / 1000;
    ball.ageMs += dtMs;
    const landed = target.touches(ball.x, ball.y, POWERS.fire.radius) && target.hit({ power: 'fire', dir: ball.dir });
    if (!landed && ball.x > LEFT && ball.x < RIGHT) return true;
    this.emit('fire-end', ball.x, ball.y, ball.dir);
    return false;
  }

  private moveBolt(bolt: Bolt, target: Fighter, dtMs: number): boolean {
    bolt.ageMs += dtMs;
    const { warningMs, strikeMs } = POWERS.lightning;
    if (!bolt.striking) {
      Object.assign(bolt, this.hand, { dir: this.dir });
      const inFront = (target.x - bolt.x) * bolt.dir > -FIGHTER.hand.x;
      bolt.endX = inFront ? target.x : edgeOf(bolt.dir);
      if (bolt.ageMs >= warningMs) {
        bolt.striking = true;
        this.finished++;
        const landed = inFront && target.touches(target.x, bolt.y, 4) && target.hit({ power: 'lightning', dir: bolt.dir });
        if (!landed) bolt.endX = edgeOf(bolt.dir);
        this.emit('bolt-strike', bolt.endX, bolt.y, bolt.dir, bolt.x);
      }
    }
    return bolt.ageMs < warningMs + strikeMs;
  }

  private moveOrb(orb: Orb, target: Fighter, dtMs: number): boolean {
    const dt = dtMs / 1000;
    orb.ageMs += dtMs;
    if (orb.heldMs === null) {
      const { speed, steer, radius } = POWERS.blackhole;
      orb.x += orb.dir * speed * dt;
      const rise = target.y - FIGHTER.body.height / 2 - orb.y;
      orb.y += Math.max(-steer * dt, Math.min(steer * dt, rise));
      if (target.state === 'ready' && !target.held && target.touches(orb.x, orb.y, radius)) {
        orb.heldMs = 0;
        target.held = true;
        target.stop();
        this.emit('orb-attach', orb.x, orb.y, orb.dir);
      } else if (orb.x < LEFT || orb.x > RIGHT) {
        this.emit('orb-burst', orb.x, orb.y, orb.dir);
        return false;
      }
      return true;
    }

    orb.heldMs += dtMs;
    // Drag the target into the orb.
    const pull = 1 - Math.exp(-9 * dt);
    target.x += (orb.x - target.x) * pull;
    target.y += (ARENA.groundY - HOLD_HEIGHT - target.y) * pull;
    target.vx = target.vy = 0;
    orb.y += (target.y - FIGHTER.body.height / 2 - orb.y) * pull;
    if (orb.heldMs < POWERS.blackhole.holdMs) return true;
    target.held = false;
    target.hit({ power: 'blackhole', dir: orb.dir, unstoppable: true });
    this.emit('orb-burst', orb.x, orb.y, orb.dir);
    return false;
  }

  private cast(action: PowerAction, target: Fighter): void {
    if (action === 'strike') return;
    const { x, y } = this.hand;
    const { dir } = this;
    if (action === 'fire') {
      this.fireballs.push({ x, y, dir, ageMs: 0 });
      this.finished++;
      this.emit('fire-cast', x, y, dir);
    } else if (action === 'lightning') {
      this.bolts.push({ x, y, dir, endX: target.x, ageMs: 0, striking: false });
      this.emit('bolt-warning', x, y, dir);
    } else {
      this.orbs.push({ x, y, dir, ageMs: 0, heldMs: null });
      this.emit('orb-release', x, y, dir);
    }
  }

  private emit(type: GameEvent['type'], x: number, y: number, dir: 1 | -1, fromX?: number): void {
    this.events.push({ type, by: this.id, x, y, dir, fromX });
  }
}

const edgeOf = (dir: 1 | -1): number => (dir === 1 ? RIGHT : LEFT);
