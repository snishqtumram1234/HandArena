const SIZE = 64;
const cache = new Map<string, HTMLCanvasElement>();

/** A soft round glow, drawn once per colour pair and reused. */
export function glow(inner: string, outer: string): HTMLCanvasElement {
  const key = inner + outer;
  const cached = cache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(SIZE / 2, SIZE / 2, 0, SIZE / 2, SIZE / 2, SIZE / 2);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.3, outer);
  // Same hue at zero alpha, so the edge does not turn grey.
  gradient.addColorStop(1, `${outer.slice(0, 7)}00`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, SIZE, SIZE);
  cache.set(key, canvas);
  return canvas;
}

export function drawGlow(
  ctx: CanvasRenderingContext2D,
  sprite: HTMLCanvasElement,
  x: number,
  y: number,
  radiusX: number,
  alpha = 1,
  radiusY = radiusX,
): void {
  if (alpha <= 0 || radiusX <= 0) return;
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(sprite, x - radiusX, y - radiusY, radiusX * 2, radiusY * 2);
  ctx.globalAlpha = 1;
}

/** Colours must be #rrggbb or #rrggbbaa. Each list runs from birth to death. */
export const FLAME = [glow('#fffbe0', '#ffd257aa'), glow('#ffe08a', '#ff9a1f99'), glow('#ff9a3a', '#f2550f80'), glow('#c93a10', '#7a160860')];
export const VOID = [glow('#f4e6ff', '#b36bffaa'), glow('#c58bff', '#7a35f099'), glow('#7d3ce0', '#3c148a80')];
export const SPARK_BLUE = [glow('#ffffff', '#7cc8ffaa'), glow('#a8dcff', '#2f8dff99')];

export const DUST = [glow('#ffb98a80', '#c9785a50')];

export const PETAL = [glow('#ffe3ef', '#e79ac0aa')];

export const LIGHT = {
  fire: glow('#ffb45a', '#ff6a1466'),
  lightning: glow('#bfe4ff', '#2f8dff66'),
  blackhole: glow('#a56bff', '#6a22e066'),
};
