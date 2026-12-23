import { describe, expect, it } from 'vitest';
import { CHECK } from '../src/config';
import { DEFAULT_LIMITS, HandCheck, RAISED } from '../src/input/handCheck';
import type { CheckShape, Role } from '../src/input/handCheck';
import { isProfile } from '../src/input/handProfile';
import { FINGERS } from '../src/input/landmarks';
import type { Point } from '../src/input/landmarks';

const PALM = 0.15;

/** A hand whose fingers reach exactly these distances past their middle joint, in palm sizes. */
function reaching(reach: number[]): Point[] {
  const points = Array.from({ length: 21 }, () => ({ x: 0, y: 0 }));
  points[9] = { x: 0, y: -PALM };
  FINGERS.forEach(([pip, tip], i) => {
    points[pip] = { x: 0, y: -1.4 * PALM };
    points[tip] = { x: 0, y: -(1.4 + reach[i]) * PALM };
  });
  return points;
}

type Player = (shape: CheckShape, role: Role, round: 1 | 2) => number[];
const normal: Player = (shape) => RAISED[shape].map((up) => (up ? 0.5 : -0.3));

function run(player: Player) {
  const check = new HandCheck({ move: DEFAULT_LIMITS, power: DEFAULT_LIMITS });
  for (let now = 0; check.step && now < 200_000; now += 33) {
    const { role, shape, round } = check.step;
    const hands: Record<Role, Point[] | null> = { move: null, power: null };
    hands[role] = reaching(player(shape, role, round).map((r) => r + Math.sin(now) * 0.03));
    check.update(hands, now);
  }
  return check.result();
}

describe('HandCheck', () => {
  it('keeps the standard settings when they already read everything', () => {
    const result = run(normal);
    expect(result.after).toBe(1);
    expect(result.changed).toEqual([]);
    expect(result.limits.move).toBe(DEFAULT_LIMITS);
    expect(result.tracksPerSecond).toBeCloseTo(1000 / 33, 0);
  });

  it('learns a pinky that rises with the ring finger', () => {
    const result = run((shape, role) => {
      const reach = normal(shape, role, 1);
      if (shape === 'three') reach[3] = 0.28;
      return reach;
    });
    expect(result.before).toBeLessThan(0.95);
    expect(result.after).toBe(1);
    expect(result.changed).toEqual(['move']);
  });

  it('learns fingers that never stretch fully', () => {
    const result = run((shape) => RAISED[shape].map((up) => (up ? 0.15 : -0.35)));
    expect(result.before).toBeLessThan(0.5);
    expect(result.after).toBe(1);
  });

  it('survives one wrong gesture while learning', () => {
    const result = run((shape, role, round) => normal(round === 1 && role === 'move' && shape === 'two' ? 'fist' : shape, role, round));
    expect(result.after).toBe(1);
  });

  it('reports a gesture the player cannot make, and does not invent limits for it', () => {
    const result = run((shape, role) => normal(shape === 'three' ? 'open' : shape, role, 1));
    expect(result.scores.find((s) => s.shape === 'three')!.score).toBe(0);
    expect(result.scores.filter((s) => s.shape !== 'three').every((s) => s.score === 1)).toBe(true);
  });

  it('waits while the hand it needs is out of view', () => {
    const check = new HandCheck({ move: DEFAULT_LIMITS, power: DEFAULT_LIMITS });
    for (let now = 0; now < 20_000; now += 33) check.update({ move: null, power: reaching([0, 0, 0, 0]) }, now);
    expect(check.index).toBe(0);
  });

  it('takes about a minute or less', () => {
    const { steps } = new HandCheck({ move: DEFAULT_LIMITS, power: DEFAULT_LIMITS });
    expect(steps.length * (CHECK.prepareMs + CHECK.measureMs)).toBeLessThan(60_000);
  });
});

describe('isProfile', () => {
  it('accepts saved limits and refuses anything else', () => {
    const good = JSON.parse(JSON.stringify({ Left: DEFAULT_LIMITS, Right: DEFAULT_LIMITS }));
    expect(isProfile(good)).toBe(true);
    for (const bad of [null, 5, {}, { Left: [], Right: [] }, { ...good, Left: [null, null, null, null] }, { ...good, Right: Array(4).fill({ up: 0, down: 1 }) }]) {
      expect(isProfile(bad)).toBe(false);
    }
  });
});
