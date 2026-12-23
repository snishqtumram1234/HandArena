import { ARENA, EFFECTS, POWERS } from '../config';
import type { GameEvent } from '../game/events';
import type { Bolt, Fireball, Orb, Powers } from '../game/powers';
import { drawBolt, makeBolt } from './lightning';
import type { Path } from './lightning';
import { ParticlePool, random } from './particles';
import { DUST, FLAME, LIGHT, SPARK_BLUE, VOID, drawGlow } from './sprites';

type Element = keyof typeof LIGHT;

interface Ring {
  x: number;
  y: number;
  age: number;
  life: number;
  radius: number;
  width: number;
  color: string;
}

interface Flash {
  x: number;
  y: number;
  age: number;
  life: number;
  radius: number;
  element: Element;
}

/** How often a lightning bolt changes shape, in seconds. */
const BOLT_REDRAW = 0.055;
const TAU = Math.PI * 2;

/** Everything you see when a power is used. Reads the powers but never changes them. */
export class PowerEffects {
  private readonly particles = new ParticlePool(EFFECTS.maxParticles);
  private rings: Ring[] = [];
  private flashes: Flash[] = [];
  /** The current jagged shape of each bolt. */
  private readonly shapes = new WeakMap<Bolt, { paths: Path[]; age: number }>();
  private time = 0;
  private shake = 0;

  constructor(private readonly reduced: boolean) {}

  get particleCount(): number {
    return this.particles.count;
  }

  update(dt: number, all: Powers[], events: GameEvent[]): void {
    this.time += dt;
    this.shake *= Math.exp(-dt * 7);
    for (const event of events) this.react(event);

    for (const powers of all) {
      for (const ball of powers.fireballs) this.trailFire(ball, dt);
      for (const bolt of powers.bolts) this.updateBolt(bolt, dt);
      if (powers.charge > 0) this.gather(powers.hand, powers.charge, dt);
      for (const orb of powers.orbs) this.feedOrb(orb, dt);
    }

    this.particles.update(dt);
    this.rings = this.rings.filter((r) => (r.age += dt) < r.life);
    this.flashes = this.flashes.filter((f) => (f.age += dt) < f.life);
  }

  /** Share of particles to show, 0 to 1. */
  set detail(share: number) {
    this.particles.detail = share;
  }

  /** Moves the camera. Call before drawing the arena. */
  applyShake(ctx: CanvasRenderingContext2D): void {
    if (this.shake < 0.3) return;
    ctx.translate(Math.sin(this.time * 71) * this.shake, Math.sin(this.time * 97 + 1) * this.shake * 0.7);
  }

  draw(ctx: CanvasRenderingContext2D, all: Powers[]): void {
    const fireballs = all.flatMap((p) => p.fireballs);
    const orbs = all.flatMap((p) => p.orbs);
    const charging = all.filter((p) => p.charge > 0);
    ctx.save();
    // Darkness around black holes goes under every light.
    for (const orb of orbs) this.drawShade(ctx, orb.x, orb.y, orbSize(orb) * 5);
    for (const { hand, charge } of charging) this.drawShade(ctx, hand.x, hand.y, 130 * charge);

    ctx.globalCompositeOperation = 'lighter';
    for (const ball of fireballs) this.light(ctx, 'fire', ball.x, ball.y, 230, 0.5);
    for (const orb of orbs) this.light(ctx, 'blackhole', orb.x, orb.y, 260, 0.45);
    for (const { hand, charge } of charging) this.light(ctx, 'blackhole', hand.x, hand.y, 190 * charge, 0.45);
    for (const f of this.flashes) {
      const fade = (1 - f.age / f.life) ** 2;
      this.light(ctx, f.element, f.x, f.y, f.radius, fade * (this.reduced ? EFFECTS.reducedLight : 0.85));
    }

    for (const ball of fireballs) this.drawFlames(ctx, ball);
    this.particles.draw(ctx);
    for (const ball of fireballs) this.drawFireCore(ctx, ball);
    this.drawRings(ctx);
    for (const powers of all) for (const bolt of powers.bolts) this.drawBolt(ctx, bolt);

    for (const orb of orbs) this.drawOrb(ctx, orb.x, orb.y, orbSize(orb), 1);
    for (const { hand, charge } of charging) this.drawCharge(ctx, hand, charge);
    ctx.restore();
  }

  private react({ type, x, y, dir, power, fromX = x }: GameEvent): void {
    switch (type) {
      case 'jump':
        this.dust(x, y, 12, 120);
        break;
      case 'land':
        this.dust(x, y, 20, 190);
        break;
      case 'strike':
        this.sparks(x, y, 5, 260, '#ffe2bd', 0.9, dir);
        break;
      case 'hit':
        // Powers bring their own impact, so only strikes need a full one.
        this.sparks(x + dir * -14, y, 18, 620, '#fff0d8', 1.1, dir);
        if (power === 'strike') {
          this.ring(x - dir * 14, y, 62, 0.2, 7, '#ffe9cf');
          this.addShake(EFFECTS.shake.strike);
        }
        break;
      case 'block':
        this.ring(x - dir * 40, y, 74, 0.24, 6, '#ffdcb0');
        this.sparks(x - dir * 40, y, 16, 480, '#ffdcb0', 1.2, -dir as 1 | -1);
        this.addShake(EFFECTS.shake.block);
        break;
      case 'ko':
        this.ring(x, y, 330, 0.7, 15, '#fff0d8');
        this.sparks(x, y, 60, 950, '#fff0d8', Math.PI);
        this.addShake(EFFECTS.shake.ko);
        break;
      case 'no-energy':
        break;
      case 'fire-cast':
        this.flash('fire', x, y, 210, 0.3);
        for (let i = 0; i < 26; i++) this.flame(x, y, random(60, 420) * dir, random(-0.7, 0.7), random(14, 28));
        this.sparks(x, y, 14, 420, '#ffc46b', 0.8, dir);
        break;
      case 'fire-end':
        this.flash('fire', x, y, 430, 0.55);
        this.ring(x, y, 190, 0.45, 16, '#ff9a3a');
        this.addShake(EFFECTS.shake.fire);
        for (let i = 0; i < 75; i++) this.flame(x, y, random(30, 460), random(-Math.PI, Math.PI), random(18, 46));
        this.sparks(x, y, 60, 760, '#ffd27a', Math.PI);
        break;
      case 'bolt-warning':
        this.flash('lightning', x, y, 130, 0.25);
        break;
      case 'bolt-strike':
        this.flash('lightning', x, y, 480, 0.5);
        this.flash('lightning', (x + fromX) / 2, y, 560, 0.35);
        this.flash('lightning', fromX, y, 260, 0.35);
        this.ring(x, y, 150, 0.35, 9, '#8fd0ff');
        this.addShake(EFFECTS.shake.lightning);
        this.sparks(x, y, 70, 900, '#b9e4ff', Math.PI);
        for (let i = 0; i < 24; i++) this.mote(SPARK_BLUE, x, y, random(20, 260), random(6, 16), random(0.25, 0.7));
        break;
      case 'orb-release':
        this.flash('blackhole', x, y, 280, 0.4);
        this.ring(x, y, 120, 0.4, 8, '#c58bff');
        break;
      case 'orb-attach':
        this.flash('blackhole', x, y, 360, 0.35);
        this.ring(x, y, 170, 0.35, 12, '#d9b0ff');
        this.addShake(EFFECTS.shake.attach);
        this.sparks(x, y, 40, 700, '#e2c4ff', Math.PI);
        break;
      case 'orb-burst':
        this.flash('blackhole', x, y, 620, 0.8);
        this.ring(x, y, 420, 0.75, 26, '#a45cff');
        this.ring(x, y, 280, 0.5, 12, '#f0dcff');
        this.ring(x, y, 540, 1.05, 6, '#7a35f0');
        this.addShake(EFFECTS.shake.blackhole);
        for (let i = 0; i < 140; i++) this.mote(VOID, x, y, random(60, 780), random(10, 38), random(0.5, 1.4));
        this.sparks(x, y, 90, 1100, '#e2c4ff', Math.PI);
        break;
    }
  }

  // Emitters

  private dust(x: number, y: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const side = Math.random() < 0.5 ? -1 : 1;
      this.particles.add({
        x: x + random(-18, 18), y: y + random(-3, 5), vx: side * random(speed * 0.2, speed), vy: random(-55, -5), drag: 3.5,
        life: random(0.3, 0.75), size: random(5, 13), endSize: 20, alpha: 0.2, sprites: DUST,
      });
    }
  }

  private flame(x: number, y: number, speed: number, angle: number, size: number): void {
    this.particles.add({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, gravity: -240, drag: 2.6,
      life: random(0.3, 0.85), size, endSize: size * 0.25, alpha: 0.6, sprites: FLAME,
    });
  }

  private sparks(x: number, y: number, count: number, speed: number, color: string, spread: number, dir: 1 | -1 = 1): void {
    for (let i = 0; i < count; i++) {
      const angle = random(-spread, spread);
      const v = random(speed * 0.2, speed);
      this.particles.add({
        x, y, vx: Math.cos(angle) * v * dir, vy: Math.sin(angle) * v - 60, gravity: 780, drag: 1.1,
        life: random(0.3, 1), size: random(1.2, 3), endSize: 0.4, streak: color,
      });
    }
  }

  private mote(sprites: HTMLCanvasElement[], x: number, y: number, speed: number, size: number, life: number): void {
    const angle = random(0, TAU);
    this.particles.add({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 2.2,
      life, size, endSize: 0, alpha: 0.8, sprites,
    });
  }

  private trailFire({ x, y, dir }: Fireball, dt: number): void {
    times(190 * dt, () => {
      const size = random(18, 46);
      this.particles.add({
        x: x - dir * random(0, 40), y: y + random(-24, 24), vx: dir * random(-40, 260), vy: random(-60, 40), gravity: -230, drag: 1.6,
        life: random(0.35, 1), size, endSize: size * 0.2, alpha: 0.42, sprites: FLAME,
      });
    });
    times(80 * dt, () =>
      this.particles.add({
        x, y: y + random(-12, 12), vx: dir * random(-160, 240), vy: random(-240, 90), gravity: 520, drag: 0.8,
        life: random(0.4, 1.1), size: random(1.2, 2.8), endSize: 0.4, streak: '#ffcf75',
      }),
    );
  }

  private updateBolt(bolt: Bolt, dt: number): void {
    const { x: castX, y: castY, endX, striking } = bolt;
    const shape = this.shapes.get(bolt) ?? { paths: [], age: BOLT_REDRAW };
    this.shapes.set(bolt, shape);
    shape.age += dt;
    if (shape.age >= BOLT_REDRAW) {
      shape.age = 0;
      shape.paths = makeBolt(castX, castY, endX, castY, striking ? 0.11 : 0.05, striking ? 9 : 3, striking ? 2 : 1);
    }
    times(90 * dt, () => {
      const angle = random(0, TAU);
      const d = random(35, 85);
      this.particles.add({
        x: castX + Math.cos(angle) * d, y: castY + Math.sin(angle) * d, vx: -Math.cos(angle) * d * 4, vy: -Math.sin(angle) * d * 4,
        life: 0.24, size: random(1, 2.4), endSize: 0.5, streak: '#a8dcff',
      });
    });
  }

  /** Particles spiral into the hand while a fist is held. */
  private gather({ x: castX, y: castY }: { x: number; y: number }, charge: number, dt: number): void {
    times((60 + 120 * charge) * dt, () => this.orbiter(castX, castY, random(80, 90 + 110 * charge), 1));
    this.particles.pull(castX, castY, 230, 900 * charge, 14, dt);
  }

  private feedOrb(orb: Orb, dt: number): void {
    const size = orbSize(orb);
    if (orb.heldMs === null) {
      // A violet wake shows the speed.
      times(260 * dt, () =>
        this.particles.add({
          x: orb.x - orb.dir * random(20, 70), y: orb.y + random(-32, 32), vx: orb.dir * random(60, 420), vy: random(-40, 40), drag: 2,
          life: random(0.25, 0.6), size: random(10, 30), endSize: 0, alpha: 0.6, sprites: VOID,
        }),
      );
    }
    times((orb.heldMs === null ? 80 : 380) * dt, () => this.orbiter(orb.x, orb.y, random(130, 330), 1.6));
    // Dust torn off the ground below.
    times(45 * dt, () => {
      const x = orb.x + random(-210, 210);
      this.particles.add({
        x, y: ARENA.groundY + random(0, 12), vy: random(-140, -40), life: random(0.7, 1.3),
        size: random(1.4, 3.2), endSize: 1, streak: '#b98be8',
      });
    });
    this.particles.pull(orb.x, orb.y, EFFECTS.pullRadius, EFFECTS.pullStrength, size * 0.8, dt);
  }

  private orbiter(x: number, y: number, distance: number, life: number): void {
    const angle = random(0, TAU);
    const streak = Math.random() < 0.45;
    this.particles.add({
      x: x + Math.cos(angle) * distance, y: y + Math.sin(angle) * distance * 0.8,
      vx: -Math.sin(angle) * 130, vy: Math.cos(angle) * 130, drag: 0.6,
      life: random(0.5, 1) * life, size: streak ? random(1.2, 2.6) : random(4, 11), endSize: 1.5,
      sprites: VOID, streak: streak ? '#d3a8ff' : null,
    });
  }

  private ring(x: number, y: number, radius: number, life: number, width: number, color: string): void {
    this.rings.push({ x, y, age: 0, life, radius, width, color });
  }

  private flash(element: Element, x: number, y: number, radius: number, life: number): void {
    this.flashes.push({ element, x, y, age: 0, life, radius });
  }

  private addShake(amount: number): void {
    this.shake = Math.max(this.shake, this.reduced ? EFFECTS.reducedShake : amount);
  }

  // Drawing. Everything below except the shade and the orb's core expects `lighter`.

  /** A glow in the air plus its reflection on the ground. */
  private light(ctx: CanvasRenderingContext2D, element: Element, x: number, y: number, radius: number, alpha: number): void {
    drawGlow(ctx, LIGHT[element], x, y, radius, alpha);
    drawGlow(ctx, LIGHT[element], x, ARENA.groundY + 24, radius * 1.15, alpha * 0.8, 26);
  }

  private drawShade(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, Math.max(1, radius));
    gradient.addColorStop(0, 'rgba(6, 0, 16, 0.92)');
    gradient.addColorStop(0.45, 'rgba(10, 2, 26, 0.55)');
    gradient.addColorStop(1, 'rgba(10, 2, 26, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  /** Flickering tongues that stream behind the ball, growing as it leaves the hand. */
  private drawFlames(ctx: CanvasRenderingContext2D, ball: Fireball): void {
    const stretch = Math.min(1, 0.15 + ball.ageMs / 330);
    const [x, y] = [0, 0];
    ctx.save();
    ctx.translate(ball.x, ball.y);
    ctx.scale(ball.dir, 1);
    const layers: Array<[number, number, string]> = [
      [1, 0.45, '#e8420c'],
      [0.72, 0.55, '#ff8a1c'],
      [0.42, 0.7, '#ffe08a'],
    ];
    for (const [scale, alpha, color] of layers) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let i = -3; i <= 3; i++) {
        const wave = Math.sin(this.time * 23 + i * 2.1) * 0.5 + Math.sin(this.time * 37 + i * 4.7) * 0.5;
        const length = (205 - Math.abs(i) * 34 + wave * 55) * scale * stretch;
        const base = i * 12 * scale;
        const half = 17 * scale;
        const tipY = y + base * 1.9 + wave * 24 - 14 * scale;
        ctx.moveTo(x + 12 * scale, y + base - half);
        ctx.quadraticCurveTo(x - length * 0.45, y + base - half * 1.2, x - length, tipY);
        ctx.quadraticCurveTo(x - length * 0.4, y + base + half * 1.2, x + 12 * scale, y + base + half);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFireCore(ctx: CanvasRenderingContext2D, { x, y, dir }: Fireball): void {
    const pulse = 1 + Math.sin(this.time * 31) * 0.07;
    drawGlow(ctx, FLAME[2], x, y, 100 * pulse, 0.85);
    drawGlow(ctx, FLAME[1], x, y, 62 * pulse, 1);
    drawGlow(ctx, FLAME[0], x + 5 * dir, y, 38 * pulse, 1);
  }

  private drawRings(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      const t = r.age / r.life;
      const radius = r.radius * (1 - (1 - t) ** 3);
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = (1 - t) * 0.35;
      ctx.lineWidth = r.width * (1 - t) * 2.6 + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1 - t;
      ctx.lineWidth = r.width * (1 - t) * 0.7 + 0.5;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  private drawBolt(ctx: CanvasRenderingContext2D, bolt: Bolt): void {
    const { x: castX, y: castY, endX } = bolt;
    const paths = this.shapes.get(bolt)?.paths;
    if (!paths) return;
    if (bolt.striking) {
      const t = (bolt.ageMs - POWERS.lightning.warningMs) / POWERS.lightning.strikeMs;
      const fade = Math.max(0, 1 - t * t);
      drawBolt(ctx, paths, 4.2 * (1 - t * 0.5), fade);
      drawGlow(ctx, SPARK_BLUE[0], endX, castY, 95 * fade, fade);
      drawGlow(ctx, SPARK_BLUE[0], castX, castY, 55 * fade, fade);
      return;
    }
    // The warning: a faint line showing where the bolt will land.
    const t = bolt.ageMs / POWERS.lightning.warningMs;
    drawBolt(ctx, paths, 0.7, 0.2 + 0.35 * t);
    drawGlow(ctx, SPARK_BLUE[0], castX, castY, 25 + 40 * t, 0.9);
    ctx.strokeStyle = '#8fd0ff';
    ctx.globalAlpha = 0.3 + 0.6 * t;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(endX, castY, 70 - 45 * t, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  private drawCharge(ctx: CanvasRenderingContext2D, { x, y }: { x: number; y: number }, charge: number): void {
    const ready = charge >= 1;
    const size = 6 + 20 * charge + (ready ? Math.sin(this.time * 14) * 2 : 0);
    this.drawOrb(ctx, x, y, size, 0.35 + 0.65 * charge);
    ctx.lineCap = 'round';
    ctx.strokeStyle = ready ? '#ffffff' : '#c58bff';
    ctx.lineWidth = ready ? 5 : 4;
    ctx.beginPath();
    ctx.arc(x, y, 68, -Math.PI / 2, -Math.PI / 2 + charge * TAU);
    ctx.stroke();
  }

  private drawOrb(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, alpha: number): void {
    if (size < 1) return;
    drawGlow(ctx, VOID[1], x, y, size * 3.4, alpha * 0.8);

    // Spiral arms falling inward.
    ctx.lineCap = 'round';
    for (let arm = 0; arm < 5; arm++) {
      ctx.strokeStyle = arm % 2 ? '#8a48ff' : '#d9b0ff';
      ctx.lineWidth = size * 0.09;
      ctx.globalAlpha = alpha * 0.5;
      ctx.beginPath();
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const angle = (arm / 5) * TAU + this.time * 4.5 + t * 2.6;
        const r = size * (2.9 - 1.75 * t);
        ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r * 0.86);
      }
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.32);
    this.drawDisc(ctx, size, alpha, Math.PI, TAU);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#030007';
    ctx.beginPath();
    ctx.arc(0, 0, size, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    for (const [width, color, strength] of [[0.42, '#7a2cff', 0.5], [0.2, '#c58bff', 0.8], [0.08, '#ffffff', 1]] as const) {
      ctx.globalAlpha = alpha * strength;
      ctx.strokeStyle = color;
      ctx.lineWidth = size * width;
      ctx.beginPath();
      ctx.arc(0, 0, size * 1.06, 0, TAU);
      ctx.stroke();
    }
    this.drawDisc(ctx, size, alpha, 0, Math.PI);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  /** Half of the flat disc: the far half goes behind the core, the near half in front. */
  private drawDisc(ctx: CanvasRenderingContext2D, size: number, alpha: number, from: number, to: number): void {
    ctx.lineCap = 'butt';
    for (const [radius, width, color, strength] of [[2.15, 0.5, '#5a1fd0', 0.45], [1.85, 0.3, '#a45cff', 0.7], [1.6, 0.12, '#f6e8ff', 0.95]] as const) {
      ctx.globalAlpha = alpha * strength;
      ctx.strokeStyle = color;
      ctx.lineWidth = size * width;
      ctx.beginPath();
      ctx.ellipse(0, 0, size * radius, size * radius * 0.3, 0, from, to);
      ctx.stroke();
    }
  }
}

/** Grows as it flies, swells while holding the target and collapses just before the burst. */
function orbSize(orb: Orb): number {
  const held = orb.heldMs ?? 0;
  const grow = 26 + 12 * Math.min(1, orb.ageMs / 250) + 18 * Math.min(1, held / 300);
  const collapse = Math.min(1, Math.max(0, POWERS.blackhole.holdMs - held) / 160);
  return grow * (0.15 + 0.85 * collapse) * (1 + Math.sin(orb.ageMs / 60) * 0.04);
}

/** Runs `action` this many times on average, so rates do not depend on frame rate. */
function times(average: number, action: () => void): void {
  for (let n = Math.floor(average + Math.random()); n > 0; n--) action();
}
