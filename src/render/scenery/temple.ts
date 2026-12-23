import { FULL, H, HORIZON, LEFT, TAU, brazier, gradient, mixColor, polygon, pool, seeded, sheet, slabs, stones, weather } from './paint';
import type { Ctx, Flame, Scenery } from './paint';

/** Snowy mountains: each peak has a lit and a shaded side. */
function mountains(ctx: Ctx, base: number, height: number, step: number, rock: string, snow: string, seed: number): void {
  const next = seeded(seed);
  for (let x = LEFT - step; x < LEFT + FULL + step; x += step * next(0.55, 0.95)) {
    const tall = height * next(0.55, 1);
    const half = step * next(0.75, 1.05);
    const peak: [number, number] = [x + next(-0.15, 0.15) * step, base - tall];
    const rib = (side: 1 | -1, color: string, cap: string) => {
      const points: Array<[number, number]> = [peak];
      for (let i = 1; i <= 7; i++) points.push([peak[0] + side * half * (i / 7) + next(-7, 7), peak[1] + tall * (i / 7) + next(-8, 8)]);
      polygon(ctx, ...points, [peak[0] + side * half, base + 60], [peak[0] - side * 4, base + 60]);
      ctx.fillStyle = gradient(ctx, 0, peak[1], 0, base, [0, cap], [0.34, mixColor(cap, color, 0.6)], [0.5, color], [1, mixColor(color, '#5a7396', 0.4)]);
      ctx.fill();
    };
    rib(-1, mixColor(rock, '#000000', 0.35), mixColor(snow, rock, 0.55));
    rib(1, rock, snow);
  }
}

/** One storey of the temple: lit paper windows under a sweeping roof. */
function storey(ctx: Ctx, x: number, y: number, half: number, wall: number, roof: number): void {
  ctx.fillStyle = '#2b1a1d';
  ctx.fillRect(x - half, y - wall, half * 2, wall);
  const count = Math.max(3, Math.round(half / 17));
  const bay = (half * 2) / count;
  for (let i = 0; i < count; i++) {
    const left = x - half + i * bay;
    ctx.fillStyle = gradient(ctx, 0, y - wall, 0, y, [0, '#7a3a1c'], [0.5, '#ffbd62'], [1, '#d9772c']);
    ctx.fillRect(left + bay * 0.16, y - wall * 0.72, bay * 0.68, wall * 0.62);
    ctx.strokeStyle = '#2a1310';
    ctx.lineWidth = 1.4;
    for (let k = 1; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(left + bay * (0.16 + 0.17 * k), y - wall * 0.72);
      ctx.lineTo(left + bay * (0.16 + 0.17 * k), y - wall * 0.1);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(left + bay * 0.16, y - wall * 0.42);
    ctx.lineTo(left + bay * 0.84, y - wall * 0.42);
    ctx.stroke();
    ctx.fillStyle = gradient(ctx, left - 3, 0, left + 4, 0, [0, '#8a2f26'], [1, '#3a1214']);
    ctx.fillRect(left - 3, y - wall, 6, wall);
  }
  const eave = y - wall + 5;
  const over = half * 1.42;
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(x - over, eave - roof * 0.2);
    ctx.quadraticCurveTo(x - half * 0.8, eave - roof * 0.22, x - half * 0.5, eave - roof);
    ctx.lineTo(x + half * 0.5, eave - roof);
    ctx.quadraticCurveTo(x + half * 0.8, eave - roof * 0.22, x + over, eave - roof * 0.2);
    ctx.quadraticCurveTo(x + half, eave + roof * 0.12, x, eave + roof * 0.1);
    ctx.quadraticCurveTo(x - half, eave + roof * 0.12, x - over, eave - roof * 0.2);
    ctx.closePath();
  };
  ctx.save();
  ctx.fillStyle = gradient(ctx, 0, eave - roof, 0, eave, [0, '#6f86a8'], [0.35, '#34435f'], [1, '#141a2a']);
  outline();
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = 'rgba(8, 12, 24, 0.6)';
  ctx.lineWidth = 1.6;
  for (let i = -18; i <= 18; i++) {
    ctx.beginPath();
    ctx.moveTo(x + (i / 18) * half * 0.5, eave - roof);
    ctx.quadraticCurveTo(x + (i / 18) * half * 0.8, eave - roof * 0.3, x + (i / 18) * over, eave + roof * 0.1);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(190, 215, 255, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - half * 0.5, eave - roof);
  ctx.lineTo(x + half * 0.5, eave - roof);
  ctx.stroke();
}

/** A bent old tree in blossom. */
function blossom(ctx: Ctx, x: number, base: number, scale: number, flip: 1 | -1, seed: number): void {
  const next = seeded(seed);
  const tips: Array<[number, number, number]> = [];
  const grow = (px: number, py: number, angle: number, length: number, width: number, depth: number) => {
    const ex = px + Math.cos(angle) * length;
    const ey = py + Math.sin(angle) * length;
    ctx.strokeStyle = gradient(ctx, px - width, 0, px + width, 0, [0, '#120d18'], [0.7, '#2f2533'], [1, '#7f8db0']);
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + Math.cos(angle + 0.3) * length * 0.5, py + Math.sin(angle + 0.3) * length * 0.5, ex, ey);
    ctx.stroke();
    if (depth <= 2) tips.push([ex, ey, depth]);
    if (depth === 0) return;
    for (let i = 0; i < 2 + (depth > 3 ? 0 : 1); i++) grow(ex, ey, angle + next(-0.75, 0.75), length * next(0.62, 0.85), width * 0.64, depth - 1);
  };
  ctx.save();
  ctx.translate(x, base);
  ctx.scale(scale * flip, scale);
  grow(0, 4, -Math.PI / 2 + 0.25, 74, 25, 5);
  for (const [tx, ty] of tips) {
    for (let i = 0; i < 9; i++) {
      const [bx, by, r] = [tx + next(-22, 22), ty + next(-16, 14), next(3, 9)];
      const lit = next();
      ctx.fillStyle = `rgba(${lit > 0.6 ? '255, 214, 232' : lit > 0.25 ? '206, 128, 164' : '110, 58, 96'}, ${0.4 + lit * 0.35})`;
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

function mist(ctx: Ctx, y: number, height: number, alpha: number): void {
  ctx.fillStyle = gradient(ctx, 0, y - height, 0, y + height, [0, 'rgba(150, 180, 220, 0)'], [0.5, `rgba(150, 180, 220, ${alpha})`], [1, 'rgba(150, 180, 220, 0)']);
  ctx.fillRect(LEFT, y - height, FULL, height * 2);
}

const flames: Flame[] = [
  { x: 214, y: HORIZON - 96, size: 0.8 }, { x: 1066, y: HORIZON - 96, size: 0.8 },
];

/** A mountain temple under a full moon. */
export const temple: Scenery = {
  id: 'temple',
  name: 'Moon Temple',
  flames,
  air: 'petals',
  light: { x: -0.45, y: 0.85, color: '#a9ccff', fill: '#2c3c5e' },
  layers: [
    {
      drift: 0,
      paint(ctx) {
        ctx.fillStyle = gradient(ctx, 0, 0, 0, HORIZON, [0, '#070b1d'], [0.45, '#152a52'], [0.8, '#3c5c88'], [1, '#7d9cbd']);
        ctx.fillRect(LEFT, 0, FULL, H);
        const next = seeded(515);
        for (let i = 0; i < 420; i++) {
          const y = next() ** 1.4 * 360;
          ctx.fillStyle = `rgba(225, 236, 255, ${next(0.15, 0.95) * (1 - y / 420)})`;
          const s = next() < 0.06 ? 2.1 : next(0.6, 1.4);
          ctx.fillRect(next(LEFT, LEFT + FULL), y, s, s);
        }
        pool(ctx, 380, 168, 480, '#9cc4ff99', 1, 'screen');
        sheet(ctx, (c) => {
          c.fillStyle = c.createRadialGradient(356, 146, 12, 380, 168, 88);
          (c.fillStyle as CanvasGradient).addColorStop(0, '#ffffff');
          (c.fillStyle as CanvasGradient).addColorStop(0.7, '#dfe9f7');
          (c.fillStyle as CanvasGradient).addColorStop(1, '#a5b8d6');
          c.beginPath();
          c.arc(380, 168, 84, 0, TAU);
          c.fill();
        }, (c) => weather(c, 8, 0.55, { scaleX: 0.42, scaleY: 0.42, blend: 'multiply' }));
        weather(ctx, 4, 0.5, { scaleX: 3, scaleY: 0.45, blend: 'soft-light', h: HORIZON });
      },
    },
    {
      drift: 7,
      paint(ctx) {
        sheet(ctx, (c) => mountains(c, 500, 330, 250, '#26385c', '#c8dcf5', 71), (c) => weather(c, 32, 0.55, { scaleX: 0.8, scaleY: 1.3 }));
        mist(ctx, 470, 90, 0.5);
        sheet(ctx, (c) => mountains(c, 545, 170, 170, '#16233e', '#6f8bb2', 17), (c) => weather(c, 32, 0.5));
        mist(ctx, 520, 60, 0.4);
      },
    },
    {
      drift: 16,
      paint(ctx) {
        const x = 700;
        pool(ctx, x, 400, 360, '#ff9d4a55', 0.8, 'screen');
        sheet(ctx, (c) => {
          stones(c, x - 290, HORIZON - 44, 580, 50, 15, '#4c566c', seeded(8));
          for (let i = 0; i < 6; i++) {
            c.fillStyle = mixColor('#8390a8', '#1c2436', i / 6);
            c.fillRect(x - 60 - i * 5, HORIZON - 44 + i * 8, 120 + i * 10, 8);
          }
          storey(c, x, HORIZON - 44, 205, 84, 72);
          storey(c, x, HORIZON - 187, 140, 62, 58);
          storey(c, x, HORIZON - 293, 88, 46, 58);
          c.fillStyle = '#c9a35a';
          c.fillRect(x - 2.5, HORIZON - 436, 5, 46);
          for (let i = 0; i < 4; i++) c.fillRect(x - 8 + i, HORIZON - 428 + i * 8, 16 - i * 2, 3);
        }, (c) => weather(c, 64, 0.42));
        // A low wall with a tiled cap on both sides.
        sheet(ctx, (c) => {
          for (const [from, to] of [[LEFT, x - 290], [x + 290, LEFT + FULL]]) {
            stones(c, from, HORIZON - 74, to - from, 80, 19, '#3b465d', seeded(from + 900));
            c.fillStyle = gradient(c, 0, HORIZON - 92, 0, HORIZON - 70, [0, '#8197ba'], [0.4, '#2d3a55'], [1, '#121827']);
            c.fillRect(from, HORIZON - 90, to - from, 18);
          }
        }, (c) => weather(c, 32, 0.6));
        mist(ctx, HORIZON - 10, 46, 0.34);
      },
    },
    {
      drift: 28,
      paint(ctx) {
        blossom(ctx, 20, HORIZON + 8, 1.35, 1, 303);
        blossom(ctx, 1262, HORIZON + 8, 1.25, -1, 911);
        slabs(ctx, '#46546f', seeded(64));
        weather(ctx, 16, 0.7, { scaleY: 0.35, y: HORIZON, h: H - HORIZON });
        weather(ctx, 128, 0.35, { scaleY: 0.5, y: HORIZON, h: H - HORIZON });
        // Wet stone: the moon and the warm windows shine back.
        pool(ctx, 380, HORIZON + 62, 300, '#bcd8ff77', 0.24, 'screen');
        pool(ctx, 700, HORIZON + 26, 330, '#ff9f4f66', 0.13, 'screen');
        ctx.fillStyle = gradient(ctx, 0, HORIZON, 0, H, [0, 'rgba(6, 10, 24, 0.5)'], [0.25, 'rgba(6, 10, 24, 0.1)'], [1, 'rgba(4, 6, 16, 0.78)']);
        ctx.fillRect(LEFT, HORIZON, FULL, H - HORIZON);
        for (const f of flames) {
          pool(ctx, f.x, HORIZON + 8, 180 * f.size, '#ff9a4a99', 0.2, 'screen');
          brazier(ctx, f.x, f.y + 112 * f.size + 14, f.size, '#39404f');
        }
        mist(ctx, HORIZON + 4, 22, 0.22);
      },
    },
  ],
};
