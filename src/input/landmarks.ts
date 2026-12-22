/**
 * Hand points in mirrored preview space: x grows to the user's right,
 * y grows down, and 1 unit is the frame height on both axes.
 */
export interface Point {
  x: number;
  y: number;
}

export type Side = 'Left' | 'Right';

export const WRIST = 0;
export const MIDDLE_MCP = 9;
/** [PIP, TIP] for index, middle, ring, pinky. The thumb is deliberately unused. */
export const FINGERS = [[6, 8], [10, 12], [14, 16], [18, 20]] as const;
const PALM_POINTS = [0, 5, 9, 13, 17];

export const BONES: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function palmSize(points: Point[]): number {
  return Math.max(distance(points[WRIST], points[MIDDLE_MCP]), 1e-4);
}

/** Uses only palm joints, so curling the fingers barely moves it. */
export function palmCenter(points: Point[]): Point {
  let x = 0;
  let y = 0;
  for (const i of PALM_POINTS) {
    x += points[i].x;
    y += points[i].y;
  }
  return { x: x / PALM_POINTS.length, y: y / PALM_POINTS.length };
}
