import { ARENA, SCENERY } from '../../config';

/** Tools for painting rich, still scenery once, before play. Nothing here runs during a fight. */
export type Ctx = CanvasRenderingContext2D;

export const W = ARENA.width;
/** Taller than the arena, so a tall window shows more floor. */
export const H = Math.ceil(ARENA.width / SCENERY.minShape);
/** Where the floor meets the back wall. Fighters stand a little in front of it. */
export const HORIZON = ARENA.groundY - 42;
/** Extra picture on both sides, for wide windows and drifting layers. */
export const MARGIN = 230;
export const LEFT = -MARGIN;
export const FULL = W + MARGIN * 2;
export const TAU = Math.PI * 2;

export interface Layer {
  /** How far the layer drifts, in world units. Near things drift more. */
  drift: number;
  paint(ctx: Ctx): void;
}

export interface Flame {
  x: number;
  y: number;
  size: number;
}

export interface Scenery {
  id: string;
  name: string;
  layers: Layer[];
  /** Fires that flicker, drifting with the last layer. */
  flames: Flame[];
  /** What floats in the air. */
  air: 'embers' | 'petals' | 'ash';
  /** Light that falls on the fighters. x is -1 to 1 from left to right, y is up. */
  light: { x: number; y: number; color: string; fill: string };
}

/** Repeatable pseudo-random numbers, so a place looks the same every time. */
export function seeded(seed: number): (min?: number, max?: number) => number {
  return (min = 0, max = 1) => {
    seed = (seed * 16807) % 2147483647;
    return min + (seed / 2147483647) * (max - min);
  };
}

export function gradient(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, ...stops: Array<[number, string]>): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

/** A round pool of light or darkness. */
export function pool(ctx: Ctx, x: number, y: number, radius: number, color: string, flat = 1, blend: GlobalCompositeOperation = 'source-over'): void {
  ctx.save();
  ctx.globalCompositeOperation = blend;
  ctx.translate(x, y);
  ctx.scale(1, flat);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
  g.addColorStop(0, color);
  g.addColorStop(0.4, fade(color, 0.45));
  g.addColorStop(1, fade(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
  ctx.restore();
}

/** The same colour with its opacity multiplied. Takes #rrggbb or #rrggbbaa. */
export function fade(color: string, share: number): string {
  const alpha = color.length > 7 ? parseInt(color.slice(7, 9), 16) / 255 : 1;
  const hex = Math.round(Math.max(0, Math.min(1, alpha * share)) * 255).toString(16).padStart(2, '0');
  return color.slice(0, 7) + hex;
}

/** Mixes two #rrggbb colours. */
export function mixColor(a: string, b: string, t: number): string {
  const part = (c: string, i: number) => parseInt(c.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * t).toString(16).padStart(2, '0')).join('')}`;
}

const TILE = 512;
const tiles = new Map<number, HTMLCanvasElement>();

/** Soft, seamless cloudy noise. `cells` is the size of its largest blotches: fewer is larger. */
function noiseTile(cells: number): HTMLCanvasElement {
  const known = tiles.get(cells);
  if (known) return known;
  const next = seeded(cells * 7919 + 13);
  const values = new Float32Array(TILE * TILE);
  let strength = 0.5;
  for (let size = cells; size <= 256; size *= 2) {
    const grid = Float32Array.from({ length: size * size }, () => next());
    const step = size / TILE;
    for (let y = 0; y < TILE; y++) {
      const gy = Math.floor(y * step);
      const fy = smooth(y * step - gy);
      const row = gy * size;
      const below = ((gy + 1) % size) * size;
      for (let x = 0; x < TILE; x++) {
        const gx = Math.floor(x * step);
        const fx = smooth(x * step - gx);
        const right = (gx + 1) % size;
        const top = grid[row + gx] + (grid[row + right] - grid[row + gx]) * fx;
        const bottom = grid[below + gx] + (grid[below + right] - grid[below + gx]) * fx;
        values[y * TILE + x] += (top + (bottom - top) * fy) * strength;
      }
    }
    strength *= 0.55;
  }
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = TILE;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(TILE, TILE);
  values.forEach((v, i) => {
    const grey = ((v - min) / (max - min)) * 255;
    image.data.set([grey, grey, grey, 255], i * 4);
  });
  ctx.putImageData(image, 0, 0);
  tiles.set(cells, canvas);
  return canvas;
}

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** Rubs noise into whatever is already painted (inside the current clip). */
export function weather(
  ctx: Ctx, cells: number, strength: number,
  { scaleX = 1, scaleY = 1, blend = 'overlay' as GlobalCompositeOperation, x = LEFT, y = 0, w = FULL, h = H } = {},
): void {
  const pattern = ctx.createPattern(noiseTile(cells), 'repeat')!;
  pattern.setTransform(new DOMMatrix().scale(scaleX, scaleY));
  ctx.save();
  ctx.globalCompositeOperation = blend;
  ctx.globalAlpha = strength;
  ctx.fillStyle = pattern;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

/** Keeps `paint` and its texture inside a shape, on its own sheet so the texture cannot leak. */
export function sheet(ctx: Ctx, paint: (ctx: Ctx) => void, texture: (ctx: Ctx) => void): void {
  const canvas = document.createElement('canvas');
  const t = ctx.getTransform();
  canvas.width = ctx.canvas.width;
  canvas.height = ctx.canvas.height;
  const inner = canvas.getContext('2d')!;
  inner.setTransform(t);
  paint(inner);
  // Colours only change where something is painted.
  const mask = document.createElement('canvas');
  mask.width = canvas.width;
  mask.height = canvas.height;
  const m = mask.getContext('2d')!;
  m.drawImage(canvas, 0, 0);
  texture(inner);
  inner.setTransform(1, 0, 0, 1, 0, 0);
  inner.globalCompositeOperation = 'destination-in';
  inner.globalAlpha = 1;
  inner.drawImage(mask, 0, 0);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(canvas, 0, 0);
  ctx.restore();
}

export function polygon(ctx: Ctx, ...points: Array<[number, number]>): void {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
}

/** A wall of cut stones with worn edges. */
export function stones(ctx: Ctx, x: number, y: number, w: number, h: number, row: number, color: string, next: (min?: number, max?: number) => number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = mixColor(color, '#000000', 0.55);
  ctx.fillRect(x, y, w, h);
  for (let line = 0, top = y; top < y + h; line++, top += row) {
    let left = x - next(0, row * 1.6);
    while (left < x + w) {
      const width = row * next(1.5, 2.6);
      const tone = next(-0.16, 0.16);
      ctx.fillStyle = mixColor(color, tone > 0 ? '#ffffff' : '#000000', Math.abs(tone));
      ctx.fillRect(left + 1, top + 1, width - 2, row - 2);
      ctx.fillStyle = 'rgba(255, 235, 205, 0.16)';
      ctx.fillRect(left + 1, top + 1, width - 2, Math.max(1, row * 0.08));
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.fillRect(left + 1, top + row - 1 - row * 0.12, width - 2, row * 0.12);
      left += width;
    }
  }
  ctx.restore();
}

/** Stone slabs in perspective, from the horizon to the bottom edge. */
export function slabs(ctx: Ctx, color: string, next: (min?: number, max?: number) => number, gap = 'rgba(0, 0, 0, 0.55)'): void {
  const rows = [0, 9, 21, 37, 58, 86, 122, 172, 254].map((d) => HORIZON + d);
  // Columns spread out from a point far above the horizon.
  const at = (column: number, y: number) => W / 2 + column * (52 + (y - HORIZON) * 0.62);
  for (let r = 0; r + 1 < rows.length; r++) {
    const [top, bottom] = [rows[r], rows[r + 1]];
    const shift = r % 2 ? 0.5 : 0;
    for (let c = -20; c < 20; c++) {
      const tone = next(-0.2, 0.16);
      const [a, b] = [c + shift, c + shift + 1];
      polygon(ctx, [at(a, top), top], [at(b, top), top], [at(b, bottom), bottom], [at(a, bottom), bottom]);
      ctx.fillStyle = mixColor(color, tone > 0 ? '#ffffff' : '#000000', Math.abs(tone));
      ctx.fill();
      ctx.strokeStyle = gap;
      ctx.lineWidth = 0.8 + r * 0.45;
      ctx.stroke();
      // The far edge of each slab catches the light.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 0.6 + r * 0.2;
      ctx.beginPath();
      ctx.moveTo(at(a, top) + 2, top + 1 + r * 0.4);
      ctx.lineTo(at(b, top) - 2, top + 1 + r * 0.4);
      ctx.stroke();
    }
  }
}

/** An iron bowl on a stand. The flame itself is drawn live. */
export function brazier(ctx: Ctx, x: number, base: number, scale: number, metal = '#2a211f'): void {
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(scale, scale);
  ctx.fillStyle = gradient(ctx, -26, 0, 26, 0, [0, mixColor(metal, '#ffb066', 0.35)], [0.35, metal], [1, '#0b0808']);
  polygon(ctx, [-5, -88], [5, -88], [7, -6], [-7, -6]);
  ctx.fill();
  polygon(ctx, [-20, 0], [20, 0], [12, -9], [-12, -9]);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-30, -112);
  ctx.quadraticCurveTo(-22, -84, 0, -82);
  ctx.quadraticCurveTo(22, -84, 30, -112);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffb45a';
  ctx.beginPath();
  ctx.ellipse(0, -112, 28, 5, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}
