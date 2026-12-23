import { describe, expect, it } from 'vitest';
import { FIGHT, GESTURE, POWERS } from '../src/config';
import { Game } from '../src/game/game';
import { HeldCast } from '../src/game/heldCast';
import { IDLE } from '../src/game/intent';
import type { PowerAction } from '../src/game/intent';

const STEP = 1000 / 60;

/** Shows one gesture for `ms` and returns how often its power really happened. */
function show(game: Game, action: PowerAction, ms: number, at?: (t: number) => void): number {
  const held = new HeldCast();
  const before = game.playerPowers.finished;
  held.start(action, game);
  let first: PowerAction | null = action;
  for (let t = 0; t < ms; t += STEP) {
    at?.(t);
    game.step({ ...IDLE, action: first ?? held.next(game, STEP) }, IDLE, STEP);
    first = null;
  }
  return game.playerPowers.finished - before;
}

describe('HeldCast', () => {
  it('keeps casting while the gesture is shown', () => {
    const { fire, lightning } = GESTURE.castRepeatMs;
    expect(show(new Game(), 'fire', 300)).toBe(1);
    expect(show(new Game(), 'fire', fire * 2 + 300)).toBe(3);
    expect(show(new Game(), 'lightning', lightning + 700)).toBe(2);
  });

  it('slows down to what the energy allows', () => {
    const game = new Game();
    const count = show(game, 'fire', 20_000);
    const most = (FIGHT.energy + FIGHT.energyRegen * 20) / POWERS.cost.fire;
    // A little energy is wasted while the bar is full.
    expect(count).toBeLessThanOrEqual(most);
    expect(count).toBeGreaterThanOrEqual(most - 1);
  });

  it('casts as soon as there is enough energy', () => {
    const game = new Game();
    game.player.energy = 0;
    expect(show(game, 'lightning', (POWERS.cost.lightning / FIGHT.energyRegen) * 1000 - 200)).toBe(0);
    expect(show(game, 'lightning', 1000)).toBe(1);
  });

  it('casts again after a hit cancelled the bolt, and pays only once', () => {
    const game = new Game();
    let hit = false;
    const count = show(game, 'lightning', 1200, (t) => {
      if (t > 100 && !hit) hit = game.player.hit({ power: 'strike', dir: -1 });
    });
    expect(hit).toBe(true);
    expect(count).toBe(1);
    expect(game.player.energy).toBeGreaterThan(FIGHT.energy - POWERS.cost.lightning);
  });

  it('stops asking when the gesture ends', () => {
    const game = new Game();
    game.player.energy = 0;
    const held = new HeldCast();
    held.start('fire', game);
    held.stop();
    game.player.energy = 100;
    expect(held.next(game, STEP)).toBeNull();
  });
});
