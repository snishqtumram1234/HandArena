import { ARENA, FIGHT, FIGHTER, POWERS } from '../config';
import type { FighterId, GameEvent } from './events';
import type { PlayerIntent, PowerAction } from './intent';

export interface Act {
  kind: PowerAction;
  ageMs: number;
}

export interface Hit {
  power: PowerAction;
  dir: 1 | -1;
  /** Ignores blocks and immunity. */
  unstoppable?: boolean;
}

/** One fighter's body: where it is and what it is doing. Knows nothing about drawing. */
export class Fighter {
  x: number;
  /** Height of the feet. The ground is `ARENA.groundY`, and up is smaller. */
  y = ARENA.groundY;
  vx = 0;
  vy = 0;
  /** 1 looks right, -1 looks left. */
  facing: 1 | -1;
  health = FIGHT.health;
  energy = FIGHT.energy;
  state: 'ready' | 'down' | 'won' = 'ready';
  stunMs = 0;
  immuneMs = 0;
  /** Caught in a black hole, which moves the body instead. */
  held = false;
  /** True on the update where a strike reaches full stretch. */
  struck = false;
  blocking = false;
  charge = 0;
  act: Act | null = null;
  /** Counts strikes, so punches and kicks can alternate. */
  strikes = 0;
  /** Time since landing. */
  landedMs = Infinity;
  events: GameEvent[] = [];
  private pending: { action: PowerAction; leftMs: number } | null = null;
  private jumpLeftMs = 0;

  constructor(readonly id: FighterId = 0, x: number = FIGHTER.startX, facing: 1 | -1 = 1) {
    this.x = x;
    this.facing = facing;
  }

  /** Back to full strength for a new round. */
  reset(x: number, facing: 1 | -1): void {
    Object.assign(this, new Fighter(this.id, x, facing));
  }

  /** Able to act: not stunned, held, beaten or celebrating. */
  get free(): boolean {
    return this.state === 'ready' && this.stunMs <= 0 && !this.held;
  }

  /** Whether a round thing at this point overlaps the body. */
  touches(x: number, y: number, radius: number): boolean {
    const { halfWidth, height } = FIGHTER.body;
    return Math.abs(x - this.x) < halfWidth + radius && y - radius < this.y && y + radius > this.y - height;
  }

  /** Takes a hit. Returns false if it had no effect. */
  hit({ power, dir, unstoppable = false }: Hit): boolean {
    if (this.state !== 'ready') return false;
    if (!unstoppable && (this.immuneMs > 0 || this.held)) return false;
    const blocked = this.blocking && !unstoppable;
    const chest = this.y - FIGHTER.hand.y;
    this.health = Math.max(0, this.health - POWERS.damage[power] * (blocked ? 1 - FIGHT.blockShare : 1));
    this.vx = dir * POWERS.push[power] * (blocked ? 0.5 : 1);
    this.emit(blocked ? 'block' : 'hit', this.x, chest, dir, power);
    if (!blocked) {
      this.stunMs = FIGHT.stunMs;
      this.immuneMs = FIGHT.stunMs + FIGHT.graceMs;
      this.stop();
    }
    if (this.health <= 0) {
      this.state = 'down';
      this.stop();
      this.vx = dir * Math.max(300, POWERS.push[power]);
      this.vy = -430;
      // Lift off, or the ground would cancel the fall.
      this.y = Math.min(this.y, ARENA.groundY - 1);
      this.emit('ko', this.x, chest, dir, power);
    }
    return true;
  }

  /** Drops whatever the fighter was doing. */
  stop(): void {
    this.act = null;
    this.pending = null;
    this.jumpLeftMs = 0;
    this.blocking = false;
    this.charge = 0;
  }

  get grounded(): boolean {
    return this.y >= ARENA.groundY && this.vy >= 0;
  }

  /** Where powers leave the body. */
  get hand(): { x: number; y: number } {
    return handOf(this);
  }

  /** Returns the action that starts on this update, if any. */
  step(intent: PlayerIntent, dtMs: number): PowerAction | null {
    const dt = dtMs / 1000;
    this.landedMs += dtMs;
    this.struck = false;
    this.stunMs = Math.max(0, this.stunMs - dtMs);
    this.immuneMs = Math.max(0, this.immuneMs - dtMs);
    if (this.held) return null;
    if (this.state === 'ready') this.energy = Math.min(FIGHT.energy, this.energy + FIGHT.energyRegen * dt);
    this.charge = this.free && this.energy >= POWERS.cost.blackhole ? intent.charge : 0;

    if (this.act) {
      const before = this.act.ageMs;
      this.act.ageMs += dtMs;
      const { hitMs, reach } = FIGHTER.strike;
      if (this.act.kind === 'strike' && before < hitMs && this.act.ageMs >= hitMs) {
        this.struck = true;
        this.emit('strike', this.x + this.facing * reach, this.hand.y);
      }
      if (this.act.ageMs >= FIGHTER.busyMs[this.act.kind]) this.act = null;
    }

    if (intent.action) this.pending = { action: intent.action, leftMs: FIGHTER.actionBufferMs };
    let started: PowerAction | null = null;
    if (this.pending) {
      if (this.free && !this.act) {
        started = this.begin(this.pending.action);
        this.pending = null;
      } else if ((this.pending.leftMs -= dtMs) <= 0) {
        this.pending = null;
      }
    }

    // An action opens the guard. Holding block closes it again afterwards.
    this.blocking = intent.block && this.grounded && !this.act && this.free;
    this.jump(intent.jump, dtMs);
    this.move(intent, dt);
    return started;
  }

  /** Pays for an action and starts it, or refuses if there is too little energy. */
  private begin(action: PowerAction): PowerAction | null {
    if (this.energy < POWERS.cost[action]) {
      this.emit('no-energy', this.x, this.y);
      return null;
    }
    this.energy -= POWERS.cost[action];
    this.act = { kind: action, ageMs: 0 };
    if (action === 'strike') this.strikes++;
    return action;
  }

  private jump(wanted: boolean, dtMs: number): void {
    if (wanted) this.jumpLeftMs = FIGHTER.bufferMs;
    if (this.jumpLeftMs <= 0) return;
    this.jumpLeftMs -= dtMs;
    if (!this.grounded || this.act || this.blocking || !this.free) return;
    this.jumpLeftMs = 0;
    this.vy = -FIGHTER.jumpSpeed;
    this.emit('jump', this.x, this.y);
  }

  private move(intent: PlayerIntent, dt: number): void {
    let target = intent.move * FIGHTER.walkSpeed;
    if (this.grounded) {
      if (intent.charge > 0) target *= FIGHTER.chargeWalk;
      if (this.blocking || this.act) target = 0;
      if (this.act?.kind === 'strike') {
        // Step into the strike, unless the player is backing away.
        const backing = intent.move === -this.facing;
        if (this.act.ageMs >= FIGHTER.strike.hitMs || backing) target = intent.move * FIGHTER.walkSpeed * FIGHTER.strikeWalk;
        else target = this.facing * FIGHTER.strike.lunge;
      }
    }
    // Knockback slides to a stop instead of being cancelled at once.
    if (!this.free) target = 0;
    const change = FIGHTER.acceleration * (this.free ? 1 : 0.35) * dt;
    this.vx += Math.max(-change, Math.min(change, target - this.vx));
    this.x += this.vx * dt;
    if (this.x < FIGHTER.minX || this.x > FIGHTER.maxX) {
      this.x = Math.max(FIGHTER.minX, Math.min(FIGHTER.maxX, this.x));
      this.vx = 0;
    }

    if (this.grounded) return;
    this.vy += FIGHTER.gravity * dt;
    this.y += this.vy * dt;
    if (this.y >= ARENA.groundY) {
      this.y = ARENA.groundY;
      this.vy = 0;
      this.landedMs = 0;
      this.emit('land', this.x, this.y);
    }
  }

  private emit(type: GameEvent['type'], x: number, y: number, dir: 1 | -1 = this.facing, power?: PowerAction): void {
    this.events.push({ type, by: this.id, x, y, dir, power });
  }
}

export function handOf(body: { x: number; y: number; facing: number }): { x: number; y: number } {
  return { x: body.x + body.facing * FIGHTER.hand.x, y: body.y - FIGHTER.hand.y };
}
