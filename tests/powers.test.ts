import { describe, expect, it } from 'vitest';
import { GAME, GESTURE, POWERS } from '../src/config';
import type { PowerAction } from '../src/game/intent';
import { Powers } from '../src/game/powers';
import { KeyboardPower } from '../src/input/keyboard';

/** Casts once, then runs for a while. Returns events as [type, milliseconds]. */
function run(powers: Powers, action: PowerAction | null, ms: number): Array<[string, number]> {
  const seen: Array<[string, number]> = [];
  for (let t = 0; t < ms; t += GAME.stepMs) {
    powers.step({ action: t === 0 ? action : null, charge: 0 }, GAME.stepMs);
    for (const event of powers.takeEvents()) seen.push([event.type, t]);
  }
  return seen;
}

describe('Powers', () => {
  it('flies a fireball to the end of the arena', () => {
    const powers = new Powers();
    const events = run(powers, 'fire', 3000);
    expect(events.map(([type]) => type)).toEqual(['fire-cast', 'fire-end']);
    expect(events[1][1] / 1000).toBeCloseTo((POWERS.endX - POWERS.castX) / POWERS.fire.speed, 1);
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

  it('ignores casts during the cooldown', () => {
    const powers = new Powers();
    run(powers, 'fire', POWERS.cooldownMs / 2);
    expect(run(powers, 'lightning', 50)).toEqual([]);
    run(powers, null, POWERS.cooldownMs);
    expect(run(powers, 'lightning', 50)).toHaveLength(1);
  });
});

describe('KeyboardPower', () => {
  it('casts once per press', () => {
    const keys = new KeyboardPower();
    keys.press('KeyK', 0);
    expect(keys.take(0).action).toBe('fire');
    expect(keys.take(10).action).toBeNull();
    keys.press('KeyL', 20);
    expect(keys.take(20).action).toBe('lightning');
  });

  it('releases a black hole only when charged', () => {
    const keys = new KeyboardPower();
    keys.press('KeyI', 0);
    expect(keys.take(GESTURE.chargeMs / 2).charge).toBeCloseTo(0.5);
    keys.release('KeyI', GESTURE.chargeMs / 2);
    expect(keys.take(400)).toEqual({ action: null, charge: 0 });

    keys.press('KeyI', 1000);
    keys.release('KeyI', 1000 + GESTURE.chargeMs);
    expect(keys.take(1800)).toEqual({ action: 'blackhole', charge: 0 });
  });

  it('drops the charge when cancelled', () => {
    const keys = new KeyboardPower();
    keys.press('KeyI', 0);
    keys.cancel();
    keys.release('KeyI', 2000);
    expect(keys.take(2000).action).toBeNull();
  });
});
