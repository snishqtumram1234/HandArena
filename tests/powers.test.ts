import { describe, expect, it } from 'vitest';
import { GAME, GESTURE, POWERS } from '../src/config';
import type { PowerAction } from '../src/game/intent';
import { Powers } from '../src/game/powers';
import { KeyboardInput } from '../src/input/keyboard';

const HAND = { x: 320, y: 440 };

/** Casts once, then runs for a while. Returns events as [type, milliseconds]. */
function run(powers: Powers, action: PowerAction | null, ms: number): Array<[string, number]> {
  const seen: Array<[string, number]> = [];
  for (let t = 0; t < ms; t += GAME.stepMs) {
    powers.step(t === 0 ? action : null, 0, HAND, GAME.stepMs);
    for (const event of powers.events.splice(0)) seen.push([event.type, t]);
  }
  return seen;
}

describe('Powers', () => {
  it('flies a fireball to the end of the arena', () => {
    const powers = new Powers();
    const events = run(powers, 'fire', 3000);
    expect(events.map(([type]) => type)).toEqual(['fire-cast', 'fire-end']);
    expect(events[1][1] / 1000).toBeCloseTo((POWERS.endX - HAND.x) / POWERS.fire.speed, 1);
    expect(powers.fireballs).toHaveLength(0);
  });

  it('warns before lightning strikes', () => {
    const powers = new Powers();
    const events = run(powers, 'lightning', 1500);
    expect(events.map(([type]) => type)).toEqual(['bolt-warning', 'bolt-strike']);
    expect(events[1][1]).toBeGreaterThanOrEqual(POWERS.lightning.warningMs - GAME.stepMs);
    expect(powers.bolts).toHaveLength(0);
  });

  it('flies a black hole to the target, holds on, then bursts', () => {
    const powers = new Powers();
    const events = run(powers, 'blackhole', 3000);
    expect(events.map(([type]) => type)).toEqual(['orb-release', 'orb-attach', 'orb-burst']);
    expect(events[1][1]).toBeLessThan(800);
    expect(events[2][1] - events[1][1]).toBeCloseTo(POWERS.blackhole.holdMs, -2);
    expect(powers.orbs).toHaveLength(0);
  });
});

describe('KeyboardInput', () => {
  it('casts once per press', () => {
    const keys = new KeyboardInput();
    keys.press('KeyK', 0);
    expect(keys.take(0).action).toBe('fire');
    expect(keys.take(10).action).toBeNull();
    keys.press('KeyL', 20);
    expect(keys.take(20).action).toBe('lightning');
  });

  it('releases a black hole only when charged', () => {
    const keys = new KeyboardInput();
    keys.press('KeyI', 0);
    expect(keys.take(GESTURE.chargeMs / 2).charge).toBeCloseTo(0.5);
    keys.release('KeyI', GESTURE.chargeMs / 2);
    expect(keys.take(400)).toMatchObject({ action: null, charge: 0 });

    keys.press('KeyI', 1000);
    keys.release('KeyI', 1000 + GESTURE.chargeMs);
    expect(keys.take(1800)).toMatchObject({ action: 'blackhole', charge: 0 });
  });

  it('moves and blocks while keys are held, and jumps once', () => {
    const keys = new KeyboardInput();
    for (const code of ['KeyD', 'KeyS', 'KeyW']) keys.press(code, 0);
    expect(keys.take(0)).toMatchObject({ move: 1, block: true, jump: true });
    expect(keys.take(10)).toMatchObject({ move: 1, block: true, jump: false });
    keys.press('KeyA', 20);
    expect(keys.take(20).move).toBe(0);
    keys.release('KeyD', 30);
    expect(keys.take(30).move).toBe(-1);
    keys.cancel();
    expect(keys.take(40)).toMatchObject({ move: 0, block: false });
  });

  it('drops the charge when cancelled', () => {
    const keys = new KeyboardInput();
    keys.press('KeyI', 0);
    keys.cancel();
    keys.release('KeyI', 2000);
    expect(keys.take(2000).action).toBeNull();
  });
});
