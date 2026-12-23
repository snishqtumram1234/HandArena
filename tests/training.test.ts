import { describe, expect, it } from 'vitest';
import { FIGHT, GAME } from '../src/config';
import { IDLE } from '../src/game/intent';
import type { PlayerIntent } from '../src/game/intent';
import { Match } from '../src/game/match';
import { LESSONS, coachTip } from '../src/game/training';
import type { LessonId } from '../src/game/training';

/** What a player who follows the instructions does. */
const FOLLOW: Record<LessonId, Partial<PlayerIntent>> = {
  right: { move: 1 }, left: { move: -1 }, jump: { jump: true }, block: { block: true },
  strike: { action: 'strike' }, fire: { action: 'fire' }, lightning: { action: 'lightning' }, blackhole: { action: 'blackhole' },
};

function play(match: Match, ms: number, intent: (t: number) => PlayerIntent): void {
  for (let t = 0; t < ms; t += GAME.stepMs) match.step(intent(t), GAME.stepMs);
}

function startAt(id: LessonId): Match {
  const match = new Match(() => 0.5);
  match.startTraining();
  while (match.training.lesson!.id !== id) match.training.skip();
  return match;
}

describe('Training', () => {
  it.each(LESSONS.map((l) => l.id))('finishes the %s lesson by doing it', (id) => {
    const match = startAt(id);
    play(match, 12_000, (t) => {
      const { action, jump, ...held } = FOLLOW[id];
      const press = Math.floor(t / GAME.stepMs) % 60 === 0;
      return { ...IDLE, ...held, jump: Boolean(jump) && press, action: press ? action ?? null : null };
    });
    expect(match.training.index).toBeGreaterThan(LESSONS.findIndex((l) => l.id === id));
  });

  it.each(LESSONS.map((l) => l.id))('does not finish the %s lesson by doing nothing', (id) => {
    const match = startAt(id);
    play(match, 12_000, () => IDLE);
    expect(match.training).toMatchObject({ count: 0, successMs: null });
    expect(match.game.player.health).toBe(FIGHT.health);
  });

  it('leads into a sample match of one round, and can be left', () => {
    const match = startAt('blackhole');
    match.training.skip();
    match.step(IDLE, GAME.stepMs);
    expect(match).toMatchObject({ phase: 'intro', difficulty: 'sample' });
    play(match, FIGHT.introMs + 100, () => IDLE);
    expect(match.phase).toBe('fight');
    match.game.opponent.health = 1;
    match.game.opponent.hit({ power: 'strike', dir: 1 });
    play(match, FIGHT.roundEndMs + 500, () => IDLE);
    expect(match).toMatchObject({ phase: 'match-end', wins: [1, 0] });
    match.leave();
    expect(match).toMatchObject({ phase: 'practice', wins: [0, 0] });
  });
});

describe('coachTip', () => {
  it('suggests what fits the moment', () => {
    const { game } = new Match();
    expect(coachTip(game)).toBe('blackhole');
    game.player.energy = 30;
    expect(coachTip(game)).toBe('fire');
    game.player.energy = 10;
    expect(coachTip(game)).toBe('right');
    game.player.x = game.opponent.x - 80;
    expect(coachTip(game)).toBe('strike');
    game.player.x = 330;
    for (let i = 0; i < 20; i++) game.step(IDLE, { ...IDLE, action: i === 0 ? 'fire' : null }, GAME.stepMs);
    expect(coachTip(game)).toBe('block');
  });
});
