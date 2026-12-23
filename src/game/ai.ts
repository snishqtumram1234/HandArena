import { AI, FIGHTER, GESTURE, POWERS } from '../config';
import type { Difficulty } from '../config';
import type { Fighter } from './fighter';
import { canAfford } from './game';
import { IDLE } from './intent';
import type { PlayerIntent, PowerAction } from './intent';
import type { Powers } from './powers';

const STRIKE_RANGE = FIGHTER.strike.reach;

/** Decides what the opponent does, using only what a player could see. */
export class Ai {
  private readonly level: (typeof AI)[Difficulty];
  private thinkMs: number;
  private walk: -1 | 0 | 1 = 0;
  /** Closing in to strike. */
  private rushing = false;
  private chargeMs: number | null = null;
  /** Attacks already noticed, with the time left before reacting. */
  private readonly noticed = new WeakMap<object, number>();
  private guard: { inMs: number; forMs: number } | null = null;
  private jumpInMs: number | null = null;

  constructor(difficulty: Difficulty, private readonly random: () => number = Math.random) {
    this.level = AI[difficulty];
    this.thinkMs = this.between(...this.level.thinkMs);
  }

  step(me: Fighter, foe: Fighter, foePowers: Powers, dtMs: number): PlayerIntent {
    if (!me.free) {
      this.chargeMs = null;
      this.rushing = false;
      return IDLE;
    }
    this.watch(me, foe, foePowers, dtMs);

    const toward = foe.x > me.x ? 1 : -1;
    const distance = Math.abs(foe.x - me.x);
    let action: PowerAction | null = null;

    this.thinkMs -= dtMs;
    if (this.thinkMs <= 0 && this.chargeMs === null && foe.state === 'ready') {
      this.thinkMs = this.between(...this.level.thinkMs);
      action = this.decide(me, toward, distance);
    }
    if (this.rushing) {
      this.walk = toward;
      if (distance < STRIKE_RANGE) {
        this.rushing = false;
        this.walk = 0;
        action = 'strike';
      }
    }

    if (this.chargeMs !== null) {
      this.chargeMs += dtMs;
      if (!canAfford(me, 'blackhole')) this.chargeMs = null;
      else if (this.chargeMs >= GESTURE.chargeMs + 120) {
        this.chargeMs = null;
        action = 'blackhole';
      }
    }

    return {
      move: this.walk,
      jump: this.timeToJump(dtMs),
      block: this.guarding(dtMs),
      action,
      charge: this.chargeMs === null ? 0 : Math.min(1, this.chargeMs / GESTURE.chargeMs),
    };
  }

  private decide(me: Fighter, toward: 1 | -1, distance: number): PowerAction | null {
    this.rushing = false;
    this.walk = 0;
    if (this.random() < this.level.aggression) {
      if (distance < STRIKE_RANGE + 20) return 'strike';
      const pick = this.random();
      if (pick < 0.22 && canAfford(me, 'blackhole')) {
        this.chargeMs = 0;
        return null;
      }
      if (pick < 0.45 && canAfford(me, 'lightning')) return 'lightning';
      if (pick < 0.78 && canAfford(me, 'fire')) return 'fire';
      this.rushing = true;
      return null;
    }
    const pick = this.random();
    if (distance > 480) this.walk = pick < 0.7 ? toward : 0;
    else if (distance < 170) this.walk = pick < 0.5 ? (-toward as 1 | -1) : 0;
    else this.walk = pick < 0.4 ? toward : pick < 0.7 ? (-toward as 1 | -1) : 0;
    return null;
  }

  // Defence

  /** Notices each attack once, waits the reaction time, then decides whether to defend. */
  private watch(me: Fighter, foe: Fighter, powers: Powers, dtMs: number): void {
    const gap = (x: number) => Math.abs(x - me.x) - FIGHTER.body.halfWidth;
    for (const ball of powers.fireballs) {
      if ((me.x - ball.x) * ball.dir < 0) continue;
      this.react(ball, dtMs, () => {
        const arrivesMs = (gap(ball.x) / POWERS.fire.speed) * 1000;
        if (this.random() < 0.4) this.jumpInMs = Math.max(0, arrivesMs - 290);
        else this.guard = { inMs: Math.max(0, arrivesMs - 250), forMs: 480 };
      });
    }
    for (const bolt of powers.bolts) {
      if (!bolt.striking) this.react(bolt, dtMs, () => (this.guard = { inMs: 0, forMs: 380 }));
    }
    for (const orb of powers.orbs) {
      if (orb.heldMs === null) this.react(orb, dtMs, () => (this.jumpInMs = 0));
    }
    if (foe.act?.kind === 'strike' && gap(foe.x) < STRIKE_RANGE + 30) {
      this.react(foe.act, dtMs, () => (this.guard = { inMs: 0, forMs: 420 }));
    }
  }

  private react(attack: object, dtMs: number, defend: () => void): void {
    const left = this.noticed.get(attack) ?? this.level.reactionMs * this.between(0.8, 1.3);
    if (left <= 0) return;
    this.noticed.set(attack, left - dtMs);
    if (left - dtMs <= 0 && this.random() < this.level.defend) defend();
  }

  private guarding(dtMs: number): boolean {
    if (!this.guard) return false;
    if (this.guard.inMs > 0) {
      this.guard.inMs -= dtMs;
      return false;
    }
    this.guard.forMs -= dtMs;
    if (this.guard.forMs <= 0) this.guard = null;
    return true;
  }

  private timeToJump(dtMs: number): boolean {
    if (this.jumpInMs === null) return false;
    this.jumpInMs -= dtMs;
    if (this.jumpInMs > 0) return false;
    this.jumpInMs = null;
    return true;
  }

  private between(min: number, max: number): number {
    return min + this.random() * (max - min);
  }
}
