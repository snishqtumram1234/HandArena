import { random } from './particles';

export interface Path {
  points: Array<{ x: number; y: number }>;
  /** Line width relative to the main bolt. */
  width: number;
}

/** A jagged line made by repeatedly bending the middle of each segment. */
function jagged(x1: number, y1: number, x2: number, y2: number, bend: number): Path['points'] {
  let points = [{ x: x1, y: y1 }, { x: x2, y: y2 }];
  const length = Math.hypot(x2 - x1, y2 - y1);
  for (let size = length, offset = length * bend; size > 22; size /= 2, offset *= 0.52) {
    const next = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const along = random(0.35, 0.65);
      const shift = random(-offset, offset);
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      next.push(
        { x: a.x + (b.x - a.x) * along - ((b.y - a.y) / d) * shift, y: a.y + (b.y - a.y) * along + ((b.x - a.x) / d) * shift },
        b,
      );
    }
    points = next;
  }
  return points;
}

/** A main bolt with branches that split again up to `depth` times. */
export function makeBolt(x1: number, y1: number, x2: number, y2: number, bend: number, branches: number, depth = 2, width = 1): Path[] {
  const points = jagged(x1, y1, x2, y2, bend);
  const paths: Path[] = [{ points, width }];
  if (depth === 0) return paths;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const length = Math.hypot(x2 - x1, y2 - y1);
  for (let i = 0; i < branches; i++) {
    const from = points[Math.floor(random(0.08, 0.85) * points.length)];
    const turn = random(0.3, 0.95) * (Math.random() < 0.5 ? -1 : 1);
    const reach = length * random(0.14, 0.32);
    paths.push(
      ...makeBolt(from.x, from.y, from.x + Math.cos(angle + turn) * reach, from.y + Math.sin(angle + turn) * reach, bend * 1.2, 2, depth - 1, width * 0.45),
    );
  }
  return paths;
}

/** Wide faint strokes under a thin white core. Expects the `lighter` blend mode. */
export function drawBolt(ctx: CanvasRenderingContext2D, paths: Path[], width: number, alpha: number): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const layers: Array<[number, string, number]> = [
    [9, '#0b4dff', 0.16],
    [4.5, '#2186ff', 0.32],
    [2, '#69c0ff', 0.8],
    [0.9, '#ffffff', 1],
  ];
  for (const [scale, color, strength] of layers) {
    ctx.strokeStyle = color;
    ctx.globalAlpha = strength * alpha;
    for (const path of paths) {
      ctx.lineWidth = Math.max(0.6, width * path.width * scale);
      ctx.beginPath();
      path.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}
