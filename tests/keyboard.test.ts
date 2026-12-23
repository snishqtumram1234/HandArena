import { describe, expect, it } from 'vitest';
import { GESTURE } from '../src/config';
import { KeyboardInput } from '../src/input/keyboard';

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
