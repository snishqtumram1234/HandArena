import { FIGHTER, POWERS, TRAINING } from '../config';
import { canAfford } from './game';
import type { Game } from './game';
import { IDLE } from './intent';
import type { PlayerIntent, PowerAction } from './intent';

export type LessonId = 'right' | 'left' | 'jump' | 'block' | PowerAction;

export interface Lesson {
  id: LessonId;
  /** How often to do it. Walking counts milliseconds instead. */
  goal: number;
}

export const LESSONS: readonly Lesson[] = [
  { id: 'right', goal: TRAINING.walkMs },
  { id: 'left', goal: TRAINING.walkMs },
  { id: 'jump', goal: 2 },
  { id: 'block', goal: 2 },
  { id: 'strike', goal: 3 },
  { id: 'fire', goal: 2 },
  { id: 'lightning', goal: 2 },
  { id: 'blackhole', goal: 1 },
];

/** Teaches one move at a time against a harmless dummy. */
export class Training {
  index = 0;
  /** Progress toward the goal of this lesson. */
  count = 0;
  /** Time left to celebrate before the next lesson, or null while learning. */
  successMs: number | null = null;
  private dummyWaitMs = 0;

  /** Null once every lesson is over. */
  get lesson(): Lesson | null {
    return LESSONS[this.index] ?? null;
  }

  skip(): void {
    this.index++;
    this.count = 0;
    this.successMs = null;
    this.dummyWaitMs = TRAINING.firstShotMs;
  }

  /** What the dummy does: it shoots to be blocked, and comes close to be struck. */
  dummy({ player, opponent, opponentPowers }: Game, dtMs: number): PlayerIntent {
    const id = this.lesson?.id;
    const toward = player.x > opponent.x ? 1 : -1;
    const distance = Math.abs(player.x - opponent.x);
    if (id === 'strike' && distance > FIGHTER.strike.reach - 20) return { ...IDLE, move: toward };
    if (id !== 'block' || this.successMs !== null) return IDLE;
    this.dummyWaitMs -= dtMs;
    if (distance < TRAINING.shotDistance && opponent.x > FIGHTER.minX + 5 && opponent.x < FIGHTER.maxX - 5) {
      return { ...IDLE, move: toward === 1 ? -1 : 1 };
    }
    if (this.dummyWaitMs > 0 || opponentPowers.fireballs.length) return IDLE;
    this.dummyWaitMs = TRAINING.shotEveryMs;
    return { ...IDLE, action: 'fire' };
  }

  /** Call after each game update. */
  step(intent: PlayerIntent, game: Game, dtMs: number): void {
    const { lesson } = this;
    if (!lesson) return;
    if (this.successMs !== null) {
      this.successMs -= dtMs;
      if (this.successMs <= 0) this.skip();
      return;
    }
    if (lesson.id === 'right' || lesson.id === 'left') {
      if (intent.move === (lesson.id === 'right' ? 1 : -1)) this.count += dtMs;
    } else {
      for (const event of game.latest) {
        const mine = event.by === 0;
        if (lesson.id === 'jump' || lesson.id === 'block') {
          if (mine && event.type === lesson.id) this.count++;
        } else if (!mine && event.type === 'hit' && event.power === lesson.id) this.count++;
      }
    }
    if (this.count >= lesson.goal) this.successMs = TRAINING.successMs;
  }
}

/** The most useful move right now, for tips during the sample match. */
export function coachTip({ player, opponent, opponentPowers }: Game): LessonId {
  const coming = opponentPowers.fireballs.some((ball) => (player.x - ball.x) * ball.dir > 0);
  if (coming || opponentPowers.bolts.length || opponentPowers.orbs.some((orb) => orb.heldMs === null)) return 'block';
  const distance = Math.abs(opponent.x - player.x);
  if (distance < FIGHTER.strike.reach + 15) return 'strike';
  if (canAfford(player, 'blackhole')) return 'blackhole';
  if (canAfford(player, 'fire') && player.energy < POWERS.cost.blackhole - TRAINING.savingFrom) return 'fire';
  return opponent.x > player.x ? 'right' : 'left';
}
