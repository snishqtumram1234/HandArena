export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds lived and seconds to live. */
  age: number;
  life: number;
  size: number;
  endSize: number;
  alpha: number;
  gravity: number;
  /** Share of speed lost per second. */
  drag: number;
  /** Glow sprites from birth to death. Ignored when `streak` is set. */
  sprites: HTMLCanvasElement[];
  /** Colour of a thin line along the direction of travel. */
  streak: string | null;
}

const DEFAULTS: Particle = {
  x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, size: 10, endSize: 0,
  alpha: 1, gravity: 0, drag: 0, sprites: [], streak: null,
};

export const random = (min: number, max: number): number => min + Math.random() * (max - min);

/** A fixed set of particle objects, reused forever. When full, new ones are skipped. */
export class ParticlePool {
  private readonly items: Particle[];
  private live = 0;
  /** Share of new particles that are kept, 0 to 1. */
  detail = 1;

  constructor(max: number) {
    this.items = Array.from({ length: max }, () => ({ ...DEFAULTS }));
  }

  get count(): number {
    return this.live;
  }

  add(options: Partial<Particle>): void {
    if (this.live >= this.items.length || Math.random() >= this.detail) return;
    Object.assign(this.items[this.live++], DEFAULTS, options);
  }

  clear(): void {
    this.live = 0;
  }

  /** Draws particles toward a point with a swirl, and swallows those that reach it. */
  pull(x: number, y: number, radius: number, strength: number, swallow: number, dt: number): void {
    for (let i = 0; i < this.live; i++) {
      const p = this.items[i];
      const dx = x - p.x;
      const dy = y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > radius || d < 0.01) continue;
      if (d < swallow) {
        p.age = p.life;
        continue;
      }
      const force = (strength * (1.15 - d / radius) * dt) / d;
      p.vx += (dx - dy * 0.55) * force;
      p.vy += (dy + dx * 0.55) * force;
    }
  }

  update(dt: number): void {
    for (let i = this.live - 1; i >= 0; i--) {
      const p = this.items[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.live--;
        this.items[i] = this.items[this.live];
        this.items[this.live] = p;
        continue;
      }
      const keep = Math.max(0, 1 - p.drag * dt);
      p.vx *= keep;
      p.vy = p.vy * keep + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  /** Expects the `lighter` blend mode. */
  draw(ctx: CanvasRenderingContext2D): void {
    ctx.lineCap = 'round';
    for (let i = 0; i < this.live; i++) {
      const p = this.items[i];
      const t = p.age / p.life;
      const size = p.size + (p.endSize - p.size) * t;
      if (size <= 0) continue;
      // Fade in quickly, then out.
      ctx.globalAlpha = p.alpha * Math.min(1, t * 10) * (1 - t * t);
      if (p.streak) {
        ctx.strokeStyle = p.streak;
        ctx.lineWidth = size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035);
        ctx.stroke();
      } else {
        const sprite = p.sprites[Math.min(p.sprites.length - 1, Math.floor(t * p.sprites.length))];
        ctx.drawImage(sprite, p.x - size, p.y - size, size * 2, size * 2);
      }
    }
    ctx.globalAlpha = 1;
  }
}
