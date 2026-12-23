import { describe, expect, it } from 'vitest';
import { FIGHT, GAME } from '../src/config';
import type { Difficulty } from '../src/config';
import { IDLE } from '../src/game/intent';
import type { PlayerIntent, PowerAction } from '../src/game/intent';
import { Match } from '../src/game/match';

function seeded(seed: number): () => number {
  let s = seed * 7919 + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function skipTo(match: Match, phase: Match['phase'], limitMs = 90_000): void {
  for (let t = 0; t < limitMs && match.phase !== phase; t += GAME.stepMs) match.step(IDLE, GAME.stepMs);
  expect(match.phase).toBe(phase);
}

describe('Match', () => {
  it('wins the match after two knockouts', () => {
    const match = new Match(seeded(1));
    match.start('easy');
    for (let round = 1; round <= 2; round++) {
      skipTo(match, 'fight');
      expect(match.round).toBe(round);
      expect(match.game.opponent.health).toBe(FIGHT.health);
      match.game.opponent.hit({ power: 'strike', dir: 1 });
      match.game.opponent.immuneMs = 0;
      match.game.opponent.health = 1;
      match.game.opponent.hit({ power: 'strike', dir: 1 });
      match.step(IDLE, GAME.stepMs);
      expect(match.phase).toBe('round-end');
      expect(match.winner).toBe(0);
    }
    skipTo(match, 'match-end');
    expect(match.wins).toEqual([2, 0]);
  });

  it('gives a timed-out round to the healthier fighter', () => {
    const match = new Match(seeded(2));
    match.start('easy');
    skipTo(match, 'fight');
    match.timeMs = 1;
    match.game.player.health = 40;
    match.step(IDLE, GAME.stepMs);
    expect(match).toMatchObject({ timedOut: true, winner: 1, wins: [0, 1] });
  });

  it('gives a draw to nobody', () => {
    const match = new Match(seeded(3));
    match.start('easy');
    skipTo(match, 'fight');
    match.timeMs = 1;
    match.step(IDLE, GAME.stepMs);
    expect(match).toMatchObject({ winner: null, wins: [0, 0] });
    skipTo(match, 'fight');
    expect(match.round).toBe(2);
  });

  it('never hurts anyone in practice', () => {
    const match = new Match(seeded(4));
    match.game.player.x = 700;
    for (let i = 0; i < 600; i++) match.step({ ...IDLE, action: i % 60 === 0 ? 'fire' : null }, GAME.stepMs);
    expect(match.game.opponent.health).toBe(FIGHT.health);
  });
});

/** Plays like someone new: slow, random, walks forward and never defends. */
function beginner(random: () => number): (match: Match) => PlayerIntent {
  let wait = 0;
  let move: -1 | 0 | 1 = 0;
  return (match) => {
    wait -= GAME.stepMs;
    if (wait > 0) return { ...IDLE, move };
    wait = 700 + random() * 900;
    const { player, opponent } = match.game;
    const near = Math.abs(opponent.x - player.x) < 130;
    move = near ? 0 : random() < 0.5 ? 1 : 0;
    const options: PowerAction[] = near ? ['strike', 'strike', 'fire'] : ['fire', 'lightning', 'fire', 'blackhole'];
    return { ...IDLE, move, action: options[Math.floor(random() * options.length)] };
  };
}

function winRate(difficulty: Difficulty, matches: number): number {
  let won = 0;
  for (let seed = 1; seed <= matches; seed++) {
    const random = seeded(seed);
    const match = new Match(random);
    const play = beginner(random);
    match.start(difficulty);
    for (let t = 0; t < 600_000 && match.phase !== 'match-end'; t += GAME.stepMs) match.step(play(match), GAME.stepMs);
    if (match.wins[0] > match.wins[1]) won++;
  }
  return won / matches;
}

describe('difficulty', () => {
  it('lets a beginner beat Easy, and gets harder', () => {
    const [easy, normal, hard] = (['easy', 'normal', 'hard'] as const).map((level) => winRate(level, 60));
    console.log(`beginner win rate: easy ${easy}, normal ${normal}, hard ${hard}`);
    expect(easy).toBeGreaterThan(0.7);
    expect(normal).toBeLessThan(easy);
    expect(hard).toBeLessThan(normal);
  }, 30_000);
});
