import type { Point } from '../src/input/landmarks';

/** Synthetic upright hand. `up` lists index, middle, ring, pinky. */
export function hand(up: boolean[], x = 0.5, y = 0.6, size = 0.15, angle = 0): Point[] {
  const local: Point[] = [{ x: 0, y: 0 }, { x: -0.3, y: -0.2 }, { x: -0.5, y: -0.4 }, { x: -0.6, y: -0.6 }, { x: -0.7, y: -0.7 }];
  up.forEach((extended, i) => {
    const fx = -0.3 + i * 0.2;
    const heights = extended ? [1, 1.4, 1.65, 1.85] : [1, 1.3, 1.1, 0.9];
    for (const h of heights) local.push({ x: fx, y: -h });
  });
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return local.map((p) => ({ x: x + (p.x * c - p.y * s) * size, y: y + (p.x * s + p.y * c) * size }));
}

export const OPEN = [true, true, true, true];
export const FIST = [false, false, false, false];
export const POINT = [true, false, false, false];
export const TWO = [true, true, false, false];
export const THREE = [true, true, true, false];
