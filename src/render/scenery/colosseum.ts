import { FULL, H, HORIZON, LEFT, TAU, W, brazier, gradient, mixColor, polygon, pool, seeded, sheet, stones, weather } from './paint';
import type { Ctx, Flame, Scenery } from './paint';

/** The stands curve toward the viewer, so they rise and grow to both sides. */
const bend = (x: number): number => ((x - W / 2) / 870) ** 2;
const top = (x: number): number => 176 - 190 * bend(x);
const bottom = (x: number): number => HORIZON + 6 * bend(x);
/** A height on the stands: 0 at the rim, 1 at the sand. */
const level = (x: number, v: number): number => top(x) + (bottom(x) - top(x)) * v;

/** Fills a curved band of the stands between two heights. */
function band(ctx: Ctx, from: number, to: number): void {
  ctx.beginPath();
  for (let x = LEFT; x <= LEFT + FULL; x += 20) ctx.lineTo(x, level(x, from));
  for (let x = LEFT + FULL; x >= LEFT; x -= 20) ctx.lineTo(x, level(x, to));
  ctx.closePath();
}

/** Left edges of evenly built bays, which look wider the closer they are. */
function bays(count: number): number[] {
  return Array.from({ length: count + 1 }, (_, i) => {
    const u = (i / count) * 2 - 1;
    return W / 2 + 870 * Math.sign(u) * (0.72 * Math.abs(u) + 0.28 * u * u);
  });
}

function arcade(ctx: Ctx, from: number, to: number, count: number, hole: (x: number, y: number) => string): void {
  const edges = bays(count);
  for (let i = 0; i < count; i++) {
    const [a, b] = [edges[i], edges[i + 1]];
    const x = (a + b) / 2;
    const half = (b - a) * 0.31;
    const [y0, y1] = [level(x, from), level(x, to)];
    const spring = y0 + (y1 - y0) * 0.45;
    const arch = (grow: number) => {
      ctx.beginPath();
      ctx.moveTo(x - half - grow, y1);
      ctx.lineTo(x - half - grow, spring);
      ctx.ellipse(x, spring, half + grow, (spring - y0) * 0.72 + grow, 0, Math.PI, TAU);
      ctx.lineTo(x + half + grow, y1);
      ctx.closePath();
    };
    ctx.fillStyle = 'rgba(255, 214, 160, 0.3)';
    arch(2.5);
    ctx.fill();
    ctx.fillStyle = hole(x, spring);
    arch(0);
    ctx.fill();
    // The thickness of the wall, lit from the far side.
    ctx.save();
    arch(0);
    ctx.clip();
    ctx.fillStyle = 'rgba(60, 30, 20, 0.75)';
    ctx.fillRect(x < W / 2 ? x + half * 0.55 : x - half, y0, half * 0.45, y1 - y0);
    ctx.restore();
    // Half columns between the arches.
    ctx.fillStyle = gradient(ctx, a - half * 0.2, 0, a + half * 0.2, 0, [0, 'rgba(255, 214, 160, 0.45)'], [0.5, 'rgba(120, 72, 48, 0.4)'], [1, 'rgba(30, 14, 12, 0.6)']);
    ctx.fillRect(a - half * 0.2, level(a, from), half * 0.4, level(a, to) - level(a, from));
  }
}

function crowd(ctx: Ctx): void {
  const next = seeded(4242);
  const cloth = ['#6d2f2a', '#8a5a34', '#4b3a4d', '#a98556', '#35384a', '#7a3d46', '#5c5140', '#c0a077', '#2e2633'];
  for (let row = 0; row < 11; row++) {
    const v = 0.36 + row * 0.036;
    for (let x = LEFT; x < LEFT + FULL; ) {
      const size = 2.7 + 3.4 * bend(x) + row * 0.12;
      if (next() < 0.9) {
        const y = level(x, v) + next(-1, 1);
        const shade = 0.25 + next() * 0.3;
        ctx.fillStyle = mixColor(cloth[Math.floor(next() * cloth.length)], '#2a1218', shade);
        ctx.beginPath();
        ctx.ellipse(x, y + size * 1.1, size * 0.95, size * 1.4, 0, 0, TAU);
        ctx.fill();
        if (next() < 0.12) {
          ctx.lineWidth = size * 0.4;
          ctx.strokeStyle = '#5a3527';
          ctx.beginPath();
          ctx.moveTo(x, y + size * 0.4);
          ctx.lineTo(x + next(-1, 1) * size, y - size * 2);
          ctx.stroke();
        }
        ctx.fillStyle = mixColor('#b07a56', '#2a1218', shade);
        ctx.beginPath();
        ctx.arc(x, y - size * 0.55, size * 0.56, 0, TAU);
        ctx.fill();
        // Evening sun on the hair.
        ctx.fillStyle = 'rgba(255, 190, 120, 0.4)';
        ctx.fillRect(x - size * 0.4, y - size * 1.1, size * 0.8, size * 0.22);
      }
      x += size * next(1.7, 2.5);
    }
  }
}

function banner(ctx: Ctx, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = gradient(ctx, x, 0, x + w, 0, [0, mixColor(color, '#000000', 0.45)], [0.25, color], [0.5, mixColor(color, '#000000', 0.3)], [0.75, mixColor(color, '#ffb070', 0.18)], [1, mixColor(color, '#000000', 0.5)]);
  polygon(ctx, [x, y], [x + w, y], [x + w, y + h], [x + w / 2, y + h - w * 0.4], [x, y + h]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(226, 178, 96, 0.8)';
  ctx.lineWidth = w * 0.05;
  ctx.stroke();
  // Emblem: a flame inside a ring.
  const [cx, cy, r] = [x + w / 2, y + h * 0.42, w * 0.27];
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.stroke();
  ctx.fillStyle = 'rgba(226, 178, 96, 0.85)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.75);
  ctx.bezierCurveTo(cx + r * 0.9, cy, cx + r * 0.4, cy + r * 0.7, cx, cy + r * 0.7);
  ctx.bezierCurveTo(cx - r * 0.6, cy + r * 0.7, cx - r * 0.6, cy, cx, cy - r * 0.75);
  ctx.fill();
}

const flames: Flame[] = [
  { x: 118, y: HORIZON - 122, size: 1.15 }, { x: 1162, y: HORIZON - 122, size: 1.15 },
  { x: 398, y: HORIZON - 74, size: 0.62 }, { x: 882, y: HORIZON - 74, size: 0.62 },
];

/** A packed stone colosseum at sunset. */
export const colosseum: Scenery = {
  id: 'colosseum',
  name: 'Colosseum',
  flames,
  air: 'embers',
  light: { x: 0.35, y: 0.9, color: '#ffb36b', fill: '#5a3a4c' },
  layers: [
    {
      drift: 0,
      paint(ctx) {
        ctx.fillStyle = gradient(ctx, 0, 0, 0, 430, [0, '#3a3560'], [0.3, '#8a4a63'], [0.62, '#e08551'], [1, '#ffd08a']);
        ctx.fillRect(LEFT, 0, FULL, H);
        weather(ctx, 4, 0.55, { scaleX: 2.6, scaleY: 0.5, blend: 'soft-light', h: 420 });
        weather(ctx, 8, 0.4, { scaleX: 3.4, scaleY: 0.42, blend: 'overlay', h: 380 });
        pool(ctx, 800, 210, 560, '#ffcf80cc', 1, 'screen');
        pool(ctx, 800, 210, 120, '#fff3d6', 1, 'screen');
      },
    },
    {
      drift: 9,
      paint(ctx) {
        sheet(ctx, (c) => {
          band(c, 0, 1);
          c.fillStyle = gradient(c, 0, 40, 0, HORIZON, [0, '#a8714f'], [0.4, '#7d4c3c'], [1, '#4b2b2a']);
          c.fill();
          // The rim: an open arcade with the sky showing through.
          c.save();
          c.globalCompositeOperation = 'destination-out';
          arcade(c, 0.035, 0.29, 26, () => '#000000');
          c.restore();
          band(c, 0, 0.035);
          c.fillStyle = '#c08a5f';
          c.fill();
          band(c, 0.29, 0.34);
          c.fillStyle = '#9a6648';
          c.fill();
          // Rows of seats.
          for (let row = 0; row < 11; row++) {
            band(c, 0.355 + row * 0.036, 0.369 + row * 0.036);
            c.fillStyle = 'rgba(30, 12, 16, 0.6)';
            c.fill();
          }
          // Stairs between the blocks of seats.
          for (const x of bays(9).slice(1, -1)) {
            const half = 5 + 9 * bend(x);
            polygon(c, [x - half * 0.7, level(x, 0.34)], [x + half * 0.7, level(x, 0.34)], [x + half, level(x, 0.76)], [x - half, level(x, 0.76)]);
            c.fillStyle = '#8d5c45';
            c.fill();
          }
        }, (c) => {
          weather(c, 16, 0.75);
          weather(c, 64, 0.4);
        });
        crowd(ctx);
        // The wall around the sand.
        sheet(ctx, (c) => {
          band(c, 0.76, 1);
          c.save();
          c.clip();
          stones(c, LEFT, 380, FULL, H - 380, 21, '#8a5c48', seeded(31));
          c.restore();
          arcade(c, 0.83, 1, 15, () => '#160a0c');
          band(c, 0.76, 0.785);
          c.fillStyle = '#c4906a';
          c.fill();
        }, (c) => weather(c, 32, 0.7));
        for (const x of [250, 500, 780, 1030]) banner(ctx, x - 24, level(x, 0.745), 48, 92, '#8c1f27');
        // Air between us and the far side, and shade toward the sand.
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = gradient(ctx, 0, 0, 0, HORIZON, [0, 'rgba(255, 176, 106, 0.34)'], [0.5, 'rgba(120, 50, 60, 0.18)'], [1, 'rgba(24, 8, 18, 0.62)']);
        ctx.fillRect(LEFT, 0, FULL, H);
        ctx.restore();
        pool(ctx, 800, 210, 420, '#ffb86a66', 1, 'screen');
      },
    },
    {
      drift: 26,
      paint(ctx) {
        // Sand, raked and trodden.
        ctx.fillStyle = gradient(ctx, 0, HORIZON, 0, H, [0, '#8a573e'], [0.25, '#a86d47'], [0.65, '#7a4a35'], [1, '#2c1718']);
        ctx.fillRect(LEFT, HORIZON, FULL, H - HORIZON);
        weather(ctx, 8, 0.7, { scaleX: 1.6, scaleY: 0.22, y: HORIZON, h: H - HORIZON });
        weather(ctx, 128, 0.5, { scaleX: 1.2, scaleY: 0.4, y: HORIZON, h: H - HORIZON });
        const next = seeded(99);
        for (let i = 0; i < 260; i++) {
          const d = next() ** 1.5;
          const y = HORIZON + 6 + d * (H - HORIZON);
          const x = next(LEFT, LEFT + FULL);
          const size = 1.5 + d * 9;
          ctx.fillStyle = 'rgba(40, 16, 14, 0.24)';
          ctx.beginPath();
          ctx.ellipse(x, y, size, size * 0.26, 0, 0, TAU);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 206, 150, 0.2)';
          ctx.beginPath();
          ctx.ellipse(x, y + size * 0.24, size, size * 0.12, 0, 0, TAU);
          ctx.fill();
        }
        // A ring of set stones marks the fighting ground.
        ctx.strokeStyle = 'rgba(48, 22, 20, 0.5)';
        ctx.lineWidth = 9;
        ctx.beginPath();
        ctx.ellipse(W / 2, HORIZON + 96, 700, 74, 0, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 204, 150, 0.22)';
        ctx.lineWidth = 2;
        ctx.stroke();
        pool(ctx, 760, HORIZON + 40, 620, '#ffb46a70', 0.14, 'screen');
        ctx.fillStyle = gradient(ctx, 0, HORIZON - 3, 0, HORIZON + 20, [0, 'rgba(20, 6, 10, 0.75)'], [1, 'rgba(20, 6, 10, 0)']);
        ctx.fillRect(LEFT, HORIZON - 3, FULL, 24);
        for (const { x, y, size } of flames) {
          pool(ctx, x, HORIZON + 8, 190 * size, '#ff9a4a88', 0.2, 'screen');
          brazier(ctx, x, y + 112 * size + 10, size);
        }
      },
    },
  ],
};
