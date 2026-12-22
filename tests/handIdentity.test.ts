import { describe, expect, it } from 'vitest';
import { IDENTITY } from '../src/config';
import { HandIdentity } from '../src/input/handIdentity';
import type { Side } from '../src/input/landmarks';
import { OPEN, hand } from './hands';

const at = (label: Side, x: number) => ({ label, points: hand(OPEN, x) });

describe('HandIdentity', () => {
  it('starts from the labels', () => {
    const id = new HandIdentity();
    const [left, right] = [at('Left', 0.3), at('Right', 1)];
    id.update([right, left], 0);
    expect(id.get('Left', 0)).toBe(left.points);
    expect(id.get('Right', 0)).toBe(right.points);
  });

  it('keeps identity by position when labels flicker', () => {
    const id = new HandIdentity();
    id.update([at('Left', 0.3), at('Right', 1)], 0);
    const [left, right] = [at('Right', 0.32), at('Left', 0.98)];
    id.update([left, right], 30);
    expect(id.get('Left', 30)).toBe(left.points);
    expect(id.get('Right', 30)).toBe(right.points);
  });

  it('keeps a single flickering hand in its slot', () => {
    const id = new HandIdentity();
    id.update([at('Left', 0.3)], 0);
    id.update([at('Right', 0.31)], 30);
    expect(id.get('Left', 30)).not.toBeNull();
    expect(id.get('Right', 30)).toBeNull();
  });

  it('corrects a wrong start once labels stay consistent', () => {
    const id = new HandIdentity();
    id.update([at('Left', 0.3)], 0);
    for (let t = 30; t <= IDENTITY.relabelMs + 300; t += 30) id.update([at('Right', 0.3)], t);
    expect(id.get('Right', IDENTITY.relabelMs + 300)).not.toBeNull();
    expect(id.get('Left', IDENTITY.relabelMs + 300)).toBeNull();
  });

  it('uses screen position when both hands get the same label', () => {
    for (const label of ['Left', 'Right'] as const) {
      const [left, right] = [at(label, 0.3), at(label, 1)];
      for (const order of [[left, right], [right, left]]) {
        const id = new HandIdentity();
        id.update(order, 0);
        expect(id.get('Left', 0)).toBe(left.points);
        expect(id.get('Right', 0)).toBe(right.points);
      }
    }
  });

  it('recovers when the first hand seen was given the wrong side', () => {
    const id = new HandIdentity();
    id.update([at('Left', 1)], 0);
    const end = IDENTITY.relabelMs + 200;
    let left = at('Left', 0.3);
    for (let t = 30; t <= end; t += 30) {
      left = at('Left', 0.3);
      id.update([left, at('Left', 1)], t);
    }
    expect(id.get('Left', end)).toBe(left.points);
  });

  it('holds a lost hand briefly, then drops it', () => {
    const id = new HandIdentity();
    id.update([at('Left', 0.3)], 0);
    id.update([], 150);
    expect(id.get('Left', 150)).not.toBeNull();
    expect(id.get('Left', IDENTITY.holdLostMs)).toBeNull();
  });
});
