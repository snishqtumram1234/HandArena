import { FULL, H, HORIZON, LEFT, TAU, W, brazier, gradient, mixColor, polygon, pool, seeded, sheet, slabs, stones, weather } from './paint';
import type { Ctx, Flame, Scenery } from './paint';

/** Hanging or standing spikes of rock along an edge. */
function spikes(ctx: Ctx, y: number, size: number, step: number, color: string, down: boolean, seed: number, open?: [number, number]): void {
  const next = seeded(seed);
  const dir = down ? 1 : -1;
  for (let x = LEFT - step; x < LEFT + FULL + step; x += step * next(0.4, 0.9)) {
    // Leaves a gap in the middle to look through.
    const gap = open && x > open[0] && x < open[1] ? 0.35 : 1;
    const tall = size * next(0.35, 1) * gap;
    const half = step * next(0.4, 0.75);
    ctx.fillStyle = gradient(ctx, x - half, 0, x + half, 0, [0, mixColor(color, '#000000', 0.5)], [0.45, color], [0.72, mixColor(color, '#ff7a2a', 0.22)], [1, mixColor(color, '#000000', 0.6)]);
    ctx.beginPath();
    ctx.moveTo(x - half, y - dir * 60);
    ctx.lineTo(x - half, y);
    ctx.quadraticCurveTo(x - half * 0.2, y + dir * tall * 0.4, x + next(-4, 4), y + dir * tall);
    ctx.quadraticCurveTo(x + half * 0.3, y + dir * tall * 0.4, x + half, y);
    ctx.lineTo(x + half, y - dir * 60);
    ctx.fill();
  }
}

function lavaFall(ctx: Ctx, x: number, y: number, width: number, height: number): void {
  pool(ctx, x, y + height * 0.6, height * 0.75, '#ff5a1466', 1, 'screen');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - width * 0.35, y);
  ctx.bezierCurveTo(x - width * 0.6, y + height * 0.4, x - width * 0.4, y + height * 0.7, x - width * 0.7, y + height);
  ctx.lineTo(x + width * 0.7, y + height);
  ctx.bezierCurveTo(x + width * 0.35, y + height * 0.7, x + width * 0.6, y + height * 0.4, x + width * 0.35, y);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = gradient(ctx, x - width * 0.6, 0, x + width * 0.6, 0, [0, '#b32406'], [0.25, '#ff7a1c'], [0.5, '#ffe9a0'], [0.72, '#ff9a2c'], [1, '#a11d05']);
  ctx.fillRect(x - width, y, width * 2, height);
  weather(ctx, 16, 0.8, { scaleX: 0.16, scaleY: 1.5, x: x - width, y, w: width * 2, h: height });
  ctx.restore();
  pool(ctx, x, y + height, width * 2.4, '#ffd27acc', 0.3, 'screen');
}

function chain(ctx: Ctx, x: number, length: number, scale: number): void {
  for (let i = 0; i * 17 * scale < length; i++) {
    const y = i * 17 * scale;
    ctx.lineWidth = 4.4 * scale;
    ctx.strokeStyle = '#0c090b';
    ctx.beginPath();
    ctx.ellipse(x, y, (i % 2 ? 2 : 6) * scale, 11 * scale, 0, 0, TAU);
    ctx.stroke();
    ctx.lineWidth = 1.5 * scale;
    ctx.strokeStyle = 'rgba(255, 150, 80, 0.55)';
    ctx.beginPath();
    ctx.ellipse(x, y, (i % 2 ? 2 : 6) * scale, 11 * scale, 0, -0.9, 0.9);
    ctx.stroke();
  }
}

/** A square pillar with iron bands and glowing runes. */
function pillar(ctx: Ctx, x: number, half: number, seed: number): void {
  stones(ctx, x - half, -10, half * 2, HORIZON + 26, 46, '#3a2b2e', seeded(seed));
  ctx.fillStyle = gradient(ctx, x - half, 0, x + half, 0, [0, 'rgba(0, 0, 0, 0.75)'], [0.4, 'rgba(0, 0, 0, 0.1)'], [0.85, 'rgba(255, 120, 50, 0.25)'], [1, 'rgba(255, 160, 80, 0.5)']);
  ctx.fillRect(x - half, -10, half * 2, HORIZON + 26);
  for (const y of [150, 420]) {
    ctx.fillStyle = gradient(ctx, x - half, 0, x + half, 0, [0, '#0d0a0c'], [0.6, '#4a3d3c'], [0.9, '#c0703a'], [1, '#3a2018']);
    ctx.fillRect(x - half - 7, y, half * 2 + 14, 26);
    for (let i = -1; i <= 1; i++) {
      ctx.fillStyle = '#8a6a55';
      ctx.beginPath();
      ctx.arc(x + i * half * 0.65, y + 13, 4, 0, TAU);
      ctx.fill();
    }
  }
  ctx.save();
  ctx.shadowColor = '#ff6a14';
  ctx.shadowBlur = 16;
  ctx.strokeStyle = '#ffb04a';
  ctx.lineWidth = 4;
  const next = seeded(seed * 3);
  for (let i = 0; i < 4; i++) {
    const y = 210 + i * 50;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 32);
    ctx.moveTo(x, y + next(2, 12));
    ctx.lineTo(x + (next() < 0.5 ? -14 : 14), y + next(14, 26));
    ctx.moveTo(x, y + 30);
    ctx.lineTo(x + (next() < 0.5 ? -11 : 11), y + next(12, 20));
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#1b1315';
  polygon(ctx, [x - half - 14, HORIZON + 18], [x + half + 14, HORIZON + 18], [x + half + 5, HORIZON - 18], [x - half - 5, HORIZON - 18]);
  ctx.fill();
}

/** Jagged glowing cracks that run over the floor. */
function cracks(ctx: Ctx): void {
  const next = seeded(2027);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.shadowColor = '#ff5a10';
  for (let i = 0; i < 17; i++) {
    let [x, y] = [next(LEFT, LEFT + FULL), HORIZON + next(12, 150)];
    const points: Array<[number, number]> = [[x, y]];
    let angle = next(-0.5, 0.5) + (next() < 0.5 ? Math.PI : 0);
    const near = (y - HORIZON) / (H - HORIZON);
    for (let k = 0; k < 9; k++) {
      angle += next(-0.8, 0.8);
      x += Math.cos(angle) * (10 + 34 * near);
      y += Math.sin(angle) * (3 + 11 * near);
      points.push([x, Math.max(HORIZON + 5, y)]);
    }
    for (const [width, color, blur] of [[5, 'rgba(190, 40, 8, 0.65)', 14], [2.2, '#ff8a2a', 6], [0.9, '#ffe9a8', 0]] as const) {
      ctx.shadowBlur = blur;
      ctx.strokeStyle = color;
      ctx.lineWidth = width * (0.35 + near);
      ctx.beginPath();
      for (const [px, py] of points) ctx.lineTo(px, py);
      ctx.stroke();
    }
  }
  ctx.restore();
}

const flames: Flame[] = [
  { x: 300, y: HORIZON - 92, size: 0.78 }, { x: 980, y: HORIZON - 92, size: 0.78 },
];

/** A forge deep inside a volcano. */
export const forge: Scenery = {
  id: 'forge',
  name: 'Volcano Forge',
  flames,
  air: 'ash',
  light: { x: 0.15, y: 0.6, color: '#ff8a45', fill: '#54262a' },
  layers: [
    {
      drift: 0,
      paint(ctx) {
        ctx.fillStyle = gradient(ctx, 0, 0, 0, HORIZON, [0, '#12080d'], [0.4, '#371418'], [0.75, '#8f2f16'], [1, '#ff9a3a']);
        ctx.fillRect(LEFT, 0, FULL, H);
        weather(ctx, 8, 0.8, { scaleX: 1.3, scaleY: 1.1 });
        pool(ctx, W / 2, HORIZON - 30, 620, '#ff7a22bb', 0.5, 'screen');
        sheet(ctx, (c) => spikes(c, HORIZON - 40, 190, 130, '#4a1d1c', false, 5, [420, 860]), (c) => weather(c, 32, 0.8));
        lavaFall(ctx, 452, -10, 30, HORIZON - 20);
        lavaFall(ctx, 818, -10, 44, HORIZON - 20);
        // The lake of lava.
        const y = HORIZON - 44;
        ctx.fillStyle = gradient(ctx, 0, y, 0, HORIZON, [0, '#ffce6a'], [0.4, '#ff7d1e'], [1, '#c93a08']);
        ctx.fillRect(LEFT, y, FULL, 60);
        weather(ctx, 8, 0.95, { scaleX: 1.2, scaleY: 0.12, y, h: 60 });
      },
    },
    {
      drift: 12,
      paint(ctx) {
        sheet(ctx, (c) => {
          spikes(c, 40, 250, 150, '#2c1a1e', true, 23, [400, 900]);
          // Rock closes in from both sides.
          for (const side of [-1, 1]) {
            const next = seeded(60 + side);
            const points: Array<[number, number]> = [[W / 2 + side * 900, -20]];
            for (let i = 0; i <= 12; i++) points.push([W / 2 + side * (430 + 120 * Math.sin((i / 12) * Math.PI) + next(-34, 34)), -20 + (HORIZON + 40) * (i / 12)]);
            points.push([W / 2 + side * 900, HORIZON + 20]);
            polygon(c, ...points);
            c.fillStyle = gradient(c, W / 2 + side * 420, 0, W / 2 + side * 760, 0, [0, '#8f3a20'], [0.08, '#4a2422'], [0.4, '#25161b'], [1, '#0f090d']);
            c.fill();
          }
        }, (c) => {
          weather(c, 8, 0.85);
          weather(c, 32, 0.6, { scaleX: 0.7, scaleY: 1.2 });
        });
        for (const [x, length, scale] of [[360, 250, 1], [566, 150, 0.8], [735, 190, 0.8], [905, 280, 1]]) chain(ctx, x, length, scale);
        // A bridge of black iron in front of the lake.
        ctx.fillStyle = '#140d10';
        ctx.fillRect(LEFT, HORIZON - 26, FULL, 7);
        ctx.fillRect(LEFT, HORIZON - 52, FULL, 5);
        for (let x = LEFT; x < LEFT + FULL; x += 46) {
          ctx.fillRect(x, HORIZON - 60, 6, 64);
          ctx.fillStyle = 'rgba(255, 150, 70, 0.5)';
          ctx.fillRect(x + 5, HORIZON - 60, 1.4, 64);
          ctx.fillStyle = '#140d10';
        }
      },
    },
    {
      drift: 28,
      paint(ctx) {
        sheet(ctx, (c) => {
          pillar(c, 118, 46, 12);
          pillar(c, 1162, 46, 77);
          pillar(c, -150, 60, 5);
          pillar(c, 1430, 60, 6);
        }, (c) => weather(c, 32, 0.6));
        slabs(ctx, '#3c2c2e', seeded(505), 'rgba(0, 0, 0, 0.8)');
        weather(ctx, 16, 0.85, { scaleY: 0.4, y: HORIZON, h: H - HORIZON });
        pool(ctx, W / 2, HORIZON + 4, 700, '#ff7a2a77', 0.14, 'screen');
        cracks(ctx);
        ctx.fillStyle = gradient(ctx, 0, HORIZON, 0, H, [0, 'rgba(20, 5, 6, 0.1)'], [0.4, 'rgba(12, 4, 6, 0.12)'], [1, 'rgba(6, 2, 4, 0.8)']);
        ctx.fillRect(LEFT, HORIZON, FULL, H - HORIZON);
        for (const f of flames) {
          pool(ctx, f.x, HORIZON + 8, 180 * f.size, '#ff9a4a88', 0.2, 'screen');
          brazier(ctx, f.x, f.y + 112 * f.size + 14, f.size);
        }
      },
    },
  ],
};
