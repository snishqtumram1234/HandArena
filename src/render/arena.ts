import { ARENA } from '../config';
import { ParticlePool, random } from './particles';
import { FLAME } from './sprites';

const { width: W, height: H, groundY: G } = ARENA;
/** Layers are wider than the arena so they can drift. */
const MARGIN = 60;

interface Layer {
  canvas: HTMLCanvasElement;
  /** How far the layer drifts, in world units. */
  drift: number;
}

function layer(drift: number, paint: (ctx: CanvasRenderingContext2D) => void): Layer {
  const canvas = document.createElement('canvas');
  canvas.width = W + MARGIN * 2;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(MARGIN, 0);
  paint(ctx);
  return { canvas, drift };
}

/** Repeatable pseudo-random numbers, so the arena looks the same every time. */
function seeded(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function ridge(ctx: CanvasRenderingContext2D, base: number, height: number, step: number, color: string, seed: number): void {
  const next = seeded(seed);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-MARGIN, H);
  for (let x = -MARGIN; x <= W + MARGIN + step; x += step) {
    ctx.lineTo(x, base - next() * height);
    ctx.lineTo(x + step * 0.5, base - height * 0.25 - next() * height * 0.7);
  }
  ctx.lineTo(W + MARGIN, H);
  ctx.fill();
}

/** A broken stone arch, standing on the ground line. */
function ruin(ctx: CanvasRenderingContext2D, x: number, scale: number): void {
  ctx.save();
  ctx.translate(x, G + 4);
  ctx.scale(scale, 1 * Math.abs(scale));
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(8, -210);
  ctx.quadraticCurveTo(20, -300, 110, -318);
  ctx.lineTo(128, -290);
  ctx.lineTo(118, -282);
  ctx.lineTo(131, -268);
  ctx.quadraticCurveTo(62, -262, 52, -200);
  ctx.lineTo(58, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(-10, -22, 80, 22);
  ctx.fillRect(-4, -214, 64, 13);
  ctx.fillRect(168, -96, 42, 96);
  ctx.fillRect(160, -14, 58, 14);
  ctx.beginPath();
  ctx.moveTo(168, -95);
  ctx.lineTo(178, -122);
  ctx.lineTo(191, -104);
  ctx.lineTo(210, -112);
  ctx.lineTo(210, -95);
  ctx.fill();
  ctx.restore();
}

/** A dusk valley with an oversized sun and broken arches. */
export class Arena {
  private readonly layers: Layer[];
  private readonly embers = new ParticlePool(50);
  private time = 0;

  constructor() {
    this.layers = [
      layer(0, (ctx) => {
        const sky = ctx.createLinearGradient(0, 0, 0, G);
        sky.addColorStop(0, '#170d26');
        sky.addColorStop(0.45, '#4a1c3d');
        sky.addColorStop(0.8, '#a43f3a');
        sky.addColorStop(1, '#d9743f');
        ctx.fillStyle = sky;
        ctx.fillRect(-MARGIN, 0, W + MARGIN * 2, H);
        const halo = ctx.createRadialGradient(770, 400, 90, 770, 400, 520);
        halo.addColorStop(0, 'rgba(255, 176, 96, 0.55)');
        halo.addColorStop(0.35, 'rgba(255, 140, 75, 0.2)');
        halo.addColorStop(0.7, 'rgba(255, 125, 65, 0.05)');
        halo.addColorStop(1, 'rgba(255, 120, 60, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(-MARGIN, 0, W + MARGIN * 2, H);
        const sun = ctx.createLinearGradient(0, 270, 0, 530);
        sun.addColorStop(0, '#ffcf8a');
        sun.addColorStop(1, '#ee7a45');
        ctx.fillStyle = sun;
        ctx.beginPath();
        ctx.arc(770, 400, 130, 0, Math.PI * 2);
        ctx.fill();
        // Thin cloud bands across the sun.
        const next = seeded(77);
        for (let i = 0; i < 16; i++) {
          ctx.fillStyle = `rgba(70, 24, 52, ${0.12 + next() * 0.2})`;
          ctx.beginPath();
          ctx.ellipse(next() * W, 130 + next() * 340, 130 + next() * 230, 3 + next() * 8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }),
      layer(10, (ctx) => ridge(ctx, 520, 170, 150, '#6d2b40', 11)),
      layer(20, (ctx) => ridge(ctx, 565, 125, 95, '#431b33', 29)),
      layer(34, (ctx) => {
        ctx.fillStyle = '#1f0f20';
        ruin(ctx, 60, 1);
        ruin(ctx, 1235, -1.12);
        ridge(ctx, G + 6, 26, 40, '#1f0f20', 53);
      }),
      layer(34, (ctx) => {
        const ground = ctx.createLinearGradient(0, G, 0, H);
        ground.addColorStop(0, '#1c0d1a');
        ground.addColorStop(1, '#070409');
        ctx.fillStyle = ground;
        ctx.fillRect(-MARGIN, G, W + MARGIN * 2, H - G);
        ctx.fillStyle = 'rgba(255, 150, 90, 0.28)';
        ctx.fillRect(-MARGIN, G, W + MARGIN * 2, 1.5);
      }),
    ];
  }

  update(dt: number): void {
    this.time += dt;
    if (Math.random() < dt * 7) {
      const size = random(1.5, 4.5);
      this.embers.add({
        x: random(0, W), y: random(G - 60, H), vx: random(-14, 34), vy: random(-46, -18),
        life: random(4, 8), size, endSize: size * 0.4, alpha: random(0.3, 0.8), sprites: FLAME.slice(1, 3),
      });
    }
    this.embers.update(dt);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const sway = Math.sin(this.time * 0.12);
    for (const { canvas, drift } of this.layers) ctx.drawImage(canvas, sway * drift - MARGIN, 0);
    ctx.globalCompositeOperation = 'lighter';
    this.embers.draw(ctx);
    ctx.globalCompositeOperation = 'source-over';
  }
}
