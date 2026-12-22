import { ARENA, FIGHTER } from '../config';
import type { GameEvent } from './events';
import type { PlayerIntent, PowerAction } from './intent';

export interface Act {
  kind: PowerAction;
  ageMs: number;
}

/** One fighter's body: where it is and what it is doing. Knows nothing about drawing. */
export class Fighter {
  x: number;
  /** Height of the feet. The ground is `ARENA.groundY`, and up is smaller. */
  y = ARENA.groundY;
  vx = 0;
  vy = 0;
  /** 1 looks right, -1 looks left. */
  facing: 1 | -1 = 1;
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

  constructor(x: number = FIGHTER.startX) {
    this.x = x;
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
    this.charge = intent.charge;

    if (this.act) {
      const before = this.act.ageMs;
      this.act.ageMs += dtMs;
      const { hitMs, reach } = FIGHTER.strike;
      if (this.act.kind === 'strike' && before < hitMs && this.act.ageMs >= hitMs) {
        this.emit('strike', this.x + this.facing * reach, this.hand.y);
      }
      if (this.act.ageMs >= FIGHTER.busyMs[this.act.kind]) this.act = null;
    }

    if (intent.action) this.pending = { action: intent.action, leftMs: FIGHTER.bufferMs };
    let started: PowerAction | null = null;
    if (this.pending) {
      if (!this.act) {
        started = this.pending.action;
        this.act = { kind: started, ageMs: 0 };
        if (started === 'strike') this.strikes++;
        this.pending = null;
      } else if ((this.pending.leftMs -= dtMs) <= 0) {
        this.pending = null;
      }
    }

    // An action opens the guard. Holding block closes it again afterwards.
    this.blocking = intent.block && this.grounded && !this.act;
    this.jump(intent.jump, dtMs);
    this.move(intent, dt);
    return started;
  }

  private jump(wanted: boolean, dtMs: number): void {
    if (wanted) this.jumpLeftMs = FIGHTER.bufferMs;
    if (this.jumpLeftMs <= 0) return;
    this.jumpLeftMs -= dtMs;
    if (!this.grounded || this.act || this.blocking) return;
    this.jumpLeftMs = 0;
    this.vy = -FIGHTER.jumpSpeed;
    this.emit('jump', this.x, this.y);
  }

  private move(intent: PlayerIntent, dt: number): void {
    let target = intent.move * FIGHTER.walkSpeed;
    if (this.grounded) {
      if (intent.charge > 0) target *= FIGHTER.chargeWalk;
      if (this.blocking || this.act) target = 0;
      if (this.act?.kind === 'strike' && this.act.ageMs < FIGHTER.strike.hitMs) target = this.facing * FIGHTER.strike.lunge;
    }
    const change = FIGHTER.acceleration * dt;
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

  private emit(type: GameEvent['type'], x: number, y: number): void {
    this.events.push({ type, x, y });
  }
}

export function handOf(body: { x: number; y: number; facing: number }): { x: number; y: number } {
  return { x: body.x + body.facing * FIGHTER.hand.x, y: body.y - FIGHTER.hand.y };
}
