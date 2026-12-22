import { EFFECTS } from '../config';
import type { PowerAction } from '../game/intent';
import type { Point } from '../input/landmarks';
import { drawBolt, makeBolt } from './lightning';
import type { Path } from './lightning';
import { ParticlePool, random } from './particles';
import { FLAME, LIGHT, VOID, drawGlow } from './sprites';

/** Finger joints and tips where effects start. */
const EMITTERS = [4, 7, 8, 11, 12, 15, 16, 19, 20, 5, 17];

export type AuraElement = Exclude<PowerAction, 'strike'>;

/** The element burning around the player's real hand in the webcam preview. */
export class HandAura {
  private readonly particles = new ParticlePool(EFFECTS.maxPreviewParticles);
  private arcs: Path[] = [];
  private arcAge = 0;

  /** Positions and sizes are in preview pixels. `strength` is 0 to 1. */
  draw(ctx: CanvasRenderingContext2D, dt: number, element: AuraElement | null, points: Point[], center: Point, palm: number, strength: number): void {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (element && strength > 0) {
      drawGlow(ctx, LIGHT[element], center.x, center.y, palm * 2.6, strength * 0.8);
      if (element === 'fire') this.burn(points, palm, strength, dt);
      if (element === 'blackhole') this.swirl(center, palm, strength, dt);
      if (element === 'lightning') this.crackle(ctx, points, palm, strength, dt);
    }
    this.particles.update(dt);
    this.particles.draw(ctx);
    ctx.restore();
  }

  private burn(points: Point[], palm: number, strength: number, dt: number): void {
    for (const i of EMITTERS) {
      if (Math.random() > 14 * strength * dt) continue;
      const size = palm * random(0.2, 0.42);
      this.particles.add({
        ...points[i], vx: random(-0.4, 0.4) * palm, vy: random(-2.4, -0.9) * palm,
        life: random(0.3, 0.7), size, endSize: size * 0.2, alpha: 0.8, sprites: FLAME,
      });
    }
  }

  private swirl(center: Point, palm: number, strength: number, dt: number): void {
    if (Math.random() < 90 * strength * dt) {
      const angle = random(0, Math.PI * 2);
      const d = palm * random(1.4, 2.4);
      this.particles.add({
        x: center.x + Math.cos(angle) * d, y: center.y + Math.sin(angle) * d,
        vx: -Math.sin(angle) * palm * 2, vy: Math.cos(angle) * palm * 2,
        life: random(0.5, 1), size: palm * random(0.08, 0.2), endSize: 1, sprites: VOID,
      });
    }
    this.particles.pull(center.x, center.y, palm * 3, palm * 11, palm * 0.25, dt);
  }

  private crackle(ctx: CanvasRenderingContext2D, points: Point[], palm: number, strength: number, dt: number): void {
    this.arcAge += dt;
    if (this.arcAge > 0.07 || this.arcs.length === 0) {
      this.arcAge = 0;
      this.arcs = [];
      for (let i = 0; i < 5; i++) {
        const from = points[EMITTERS[Math.floor(Math.random() * EMITTERS.length)]];
        const angle = random(0, Math.PI * 2);
        const reach = palm * random(0.6, 1.5);
        this.arcs.push(...makeBolt(from.x, from.y, from.x + Math.cos(angle) * reach, from.y + Math.sin(angle) * reach, 0.18, 1, 1));
      }
    }
    drawBolt(ctx, this.arcs, 2.4, strength);
  }
}
