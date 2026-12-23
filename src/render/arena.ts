import { ARENA, GAME, SCENERY } from '../config';
import { ParticlePool, random } from './particles';
import { colosseum } from './scenery/colosseum';
import { forge } from './scenery/forge';
import { H, MARGIN } from './scenery/paint';
import type { Scenery } from './scenery/paint';
import { temple } from './scenery/temple';
import { FLAME, LIGHT, PETAL, drawGlow } from './sprites';

const { width: W, groundY: G } = ARENA;

export const SCENES: readonly Scenery[] = [colosseum, temple, forge];

interface Sheet {
  canvas: HTMLCanvasElement;
  drift: number;
}

function paintSheets(scenery: Scenery, scale: number): Sheet[] {
  return scenery.layers.map(({ drift, paint }) => {
    const canvas = document.createElement('canvas');
    canvas.width = (W + MARGIN * 2) * scale;
    canvas.height = H * scale;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);
    ctx.translate(MARGIN, 0);
    paint(ctx);
    return { canvas, drift };
  });
}

/** A small picture of a place, for its button. */
export function thumbnail(scenery: Scenery, target: HTMLCanvasElement): void {
  const ctx = target.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  const scale = target.height / H;
  for (const { canvas } of paintSheets(scenery, 0.5)) {
    ctx.drawImage(canvas, (target.width - (W + MARGIN * 2) * scale) / 2, 0, (W + MARGIN * 2) * scale, target.height);
  }
}

/** The place where the fight happens. Painted once, then only moved a little. */
export class Arena {
  scenery: Scenery = SCENES[0];
  private sheets: Sheet[] = [];
  /** All sheets combined, so most frames draw a single picture. */
  private readonly scene = document.createElement('canvas').getContext('2d', { alpha: false })!;
  private sceneAge = Infinity;
  private readonly air = new ParticlePool(46);
  private time = 0;
  /** Visible size in world units. The arena sits in the middle of the width. */
  private view = W;
  private tall: number = ARENA.height;

  choose(scenery: Scenery): void {
    this.scenery = scenery;
    this.sheets = paintSheets(scenery, SCENERY.scale);
    this.air.clear();
    this.sceneAge = Infinity;
  }

  resize(view: number, tall: number): void {
    this.view = view;
    this.tall = tall;
    this.scene.canvas.width = Math.round(view * SCENERY.scale);
    this.scene.canvas.height = Math.round(tall * SCENERY.scale);
    this.sceneAge = Infinity;
  }

  update(dt: number): void {
    this.time += dt;
    this.sceneAge += dt;
    if (Math.random() < dt * 6) this.addToAir();
    this.air.update(dt);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    if (this.sceneAge >= GAME.backgroundEvery) this.compose();
    const left = (W - this.view) / 2;
    ctx.drawImage(this.scene.canvas, left, 0, this.view, this.tall);
    ctx.globalCompositeOperation = 'lighter';
    this.drawFlames(ctx);
    this.air.draw(ctx);
    ctx.globalCompositeOperation = 'source-over';
  }

  private get sway(): number {
    return Math.sin(this.time * 0.12);
  }

  private compose(): void {
    this.sceneAge = 0;
    const { scene } = this;
    const { width, height } = scene.canvas;
    const offset = (this.view - W) / 2 - MARGIN;
    scene.setTransform(1, 0, 0, 1, 0, 0);
    for (const { canvas, drift } of this.sheets) scene.drawImage(canvas, (offset + this.sway * drift) * SCENERY.scale, 0);
    // Darker corners keep the eyes on the fight.
    const shade = scene.createRadialGradient(width / 2, height * 0.56, height * 0.45, width / 2, height * 0.56, width * 0.62);
    shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
    shade.addColorStop(1, 'rgba(4, 2, 8, 0.62)');
    scene.fillStyle = shade;
    scene.fillRect(0, 0, width, height);
  }

  /** Living fire in the bowls. */
  private drawFlames(ctx: CanvasRenderingContext2D): void {
    const drift = this.sway * (this.scenery.layers.at(-1)?.drift ?? 0);
    this.scenery.flames.forEach(({ x, y, size }, n) => {
      const flicker = 0.85 + 0.1 * Math.sin(this.time * 11 + n * 2) + 0.07 * Math.sin(this.time * 23 + n * 5);
      drawGlow(ctx, LIGHT.fire, x + drift, y - 14 * size, 150 * size * flicker, 0.5);
      for (let i = 0; i < 6; i++) {
        // Each tongue rises, shrinks and starts again.
        const t = (this.time * 1.5 + i / 6 + n * 0.37) % 1;
        const lean = Math.sin(this.time * 4 + i * 2.4 + n) * 9 * t;
        const r = (24 - 17 * t) * size;
        drawGlow(ctx, FLAME[Math.min(3, Math.floor(t * 4))], x + drift + lean * size, y + (4 - 58 * t) * size, r, 0.85 * (1 - t * 0.7), r * 1.35);
      }
    });
  }

  private addToAir(): void {
    const left = (W - this.view) / 2;
    const x = random(left, left + this.view);
    if (this.scenery.air === 'petals') {
      const size = random(2, 4.4);
      this.air.add({ x, y: random(-20, G - 120), vx: random(-55, -18), vy: random(22, 48), life: random(5, 9), size, endSize: size, alpha: random(0.35, 0.8), sprites: PETAL });
      return;
    }
    const size = random(1.5, 4.5);
    const rise = this.scenery.air === 'ash' ? 1.6 : 1;
    this.air.add({
      x, y: random(G - 60, H), vx: random(-14, 34), vy: random(-46, -18) * rise,
      life: random(4, 8), size, endSize: size * 0.4, alpha: random(0.3, 0.8), sprites: FLAME.slice(1, 3),
    });
  }
}
