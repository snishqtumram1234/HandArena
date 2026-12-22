import { ARENA, FIGHTER } from '../config';
import type { GameEvent } from '../game/events';
import type { Fighter } from '../game/fighter';
import { blendPose, blendRate, stance, targetPose } from './poses';
import { LIGHT, drawGlow, glow } from './sprites';

interface Spot {
  x: number;
  y: number;
}

type Element = keyof typeof LIGHT;

/** Bone lengths and widths. */
const BODY = { torso: 60, upperArm: 37, foreArm: 38, thigh: 47, shin: 45, ankle: 7 };
const SCARF = { links: 10, length: 10 };
/** Offscreen canvas: size, and where the fighter's feet are on it. */
const CANVAS = { width: 440, height: 340, x: 220, y: 285 };
const SUNSET = '#ff9a5c';
const EDGE: Record<Element, string> = { fire: '#ff8a2a', lightning: '#5cb8ff', blackhole: '#b070ff' };
const CAST_ELEMENT: Partial<Record<GameEvent['type'], Element>> = {
  'fire-cast': 'fire', 'bolt-warning': 'lightning', 'bolt-strike': 'lightning', 'orb-release': 'blackhole',
};
const EYE = glow('#ffffff', '#ffd9a0cc');
const EYES: Record<Element, HTMLCanvasElement> = {
  fire: glow('#fff3d0', '#ff8a2acc'), lightning: glow('#ffffff', '#5cb8ffcc'), blackhole: glow('#ffffff', '#b070ffcc'),
};
const TAU = Math.PI * 2;

function offscreen(): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = CANVAS.width;
  canvas.height = CANVAS.height;
  return canvas.getContext('2d')!;
}

/** Draws a fighter as a black shape with lit edges, glowing eyes and a trailing scarf. */
export class FighterView {
  private readonly pose = stance();
  private readonly shape = offscreen();
  private readonly edge = offscreen();
  private scarf: Array<Spot & { px: number; py: number }> = [];
  private swoosh: Array<Spot & { age: number }> = [];
  private time = 0;
  private walked = 0;
  private lastX: number;
  private element: Element | null = null;
  private heat = 0;
  private guard = 0;
  /** Where the body is drawn, smoothed between game updates. */
  private at: Spot;

  constructor(private readonly fighter: Fighter) {
    this.lastX = fighter.x;
    this.at = { x: fighter.x, y: fighter.y };
  }

  /** `aheadSeconds` is the time since the last fixed game update. */
  update(dt: number, events: GameEvent[], aheadSeconds: number): void {
    const f = this.fighter;
    this.time += dt;
    this.at = { x: f.x + f.vx * aheadSeconds, y: Math.min(ARENA.groundY, f.y + (f.grounded ? 0 : f.vy * aheadSeconds)) };
    this.walked += (f.x - this.lastX) * f.facing;
    this.lastX = f.x;
    blendPose(this.pose, targetPose(f, this.time, this.walked), blendRate(f), dt);

    this.heat = Math.max(0, this.heat - dt * 1.4);
    for (const event of events) {
      const element = CAST_ELEMENT[event.type];
      if (element) [this.element, this.heat] = [element, 1];
    }
    if (f.charge > 0) [this.element, this.heat] = ['blackhole', Math.max(this.heat, f.charge)];
    this.guard += ((f.blocking ? 1 : 0) - this.guard) * (1 - Math.exp(-dt * 18));

    this.updateScarf(dt);
    this.updateSwoosh(dt);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    this.drawShadow(ctx);
    this.paintShape();
    const left = this.at.x - CANVAS.x;
    const top = this.at.y - CANVAS.y;
    // The sun is behind the arena, so every edge gets a little warm light.
    this.paintEdge(SUNSET);
    ctx.globalAlpha = 0.5;
    ctx.drawImage(this.edge.canvas, left + 1.2, top - 1.4);
    if (this.element && this.heat > 0) {
      this.paintEdge(EDGE[this.element]);
      ctx.globalAlpha = Math.min(1, this.heat * 1.2);
      ctx.drawImage(this.edge.canvas, left + 2.6 * this.fighter.facing, top - 1.6);
      ctx.drawImage(this.edge.canvas, left - 1.2 * this.fighter.facing, top - 1.2);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(this.shape.canvas, left, top);
    this.drawLights(ctx);
  }

  // Body

  /** From pose space (x forward, y up) to the offscreen canvas. */
  private spot(x: number, y: number): Spot {
    return { x: CANVAS.x + x * this.fighter.facing, y: CANVAS.y - y };
  }

  private toWorld(x: number, y: number): Spot {
    return { x: this.at.x + x * this.fighter.facing, y: this.at.y - y };
  }

  /** A point on the torso line, `along` units above the hips. */
  private onTorso(along: number, side = 0): Spot {
    const { hipX, hipY, lean } = this.pose;
    return { x: hipX + Math.sin(lean) * along + Math.cos(lean) * side, y: hipY + Math.cos(lean) * along - Math.sin(lean) * side };
  }

  private headCenter(): Spot {
    const neck = this.onTorso(BODY.torso + 5);
    const tilt = this.pose.lean * 0.5 + this.pose.nod;
    return { x: neck.x + Math.sin(tilt) * 17 + 2, y: neck.y + Math.cos(tilt) * 17 };
  }

  private paintShape(): void {
    const ctx = this.shape;
    const p = this.pose;
    ctx.clearRect(0, 0, CANVAS.width, CANVAS.height);
    this.paintScarf(ctx);

    ctx.fillStyle = '#07040a';
    const shoulder = this.onTorso(BODY.torso - 6, 2);
    const backShoulder = this.onTorso(BODY.torso - 6, -9);
    this.paintArm(ctx, backShoulder, p.backHandX, p.backHandY);
    this.paintLeg(ctx, p.hipX - 5, p.backFootX, p.backFootY);
    this.paintTorso(ctx);
    this.paintLeg(ctx, p.hipX + 4, p.frontFootX, p.frontFootY);
    this.paintHead(ctx);
    this.paintArm(ctx, shoulder, p.frontHandX, p.frontHandY);
  }

  private paintArm(ctx: CanvasRenderingContext2D, shoulder: Spot, handX: number, handY: number): void {
    const { mid, end } = reach(shoulder, { x: handX, y: handY }, BODY.upperArm, BODY.foreArm, -1);
    this.limb(ctx, shoulder, mid, 9, 6);
    // The forearm flares into a wrapped bracer.
    const wrist = mix(mid, end, 0.82);
    this.limb(ctx, mid, wrist, 6, 7);
    this.limb(ctx, wrist, end, 5, 6.5);
  }

  private paintLeg(ctx: CanvasRenderingContext2D, hipX: number, footX: number, footY: number): void {
    const hip = { x: hipX, y: this.pose.hipY };
    const { mid, end } = reach(hip, { x: footX, y: footY + BODY.ankle }, BODY.thigh, BODY.shin, 1);
    this.limb(ctx, hip, mid, 13, 9.5);
    // Loose trousers gathered at the shin.
    const cuff = mix(mid, end, 0.6);
    this.limb(ctx, mid, cuff, 9.5, 8.5);
    this.limb(ctx, cuff, end, 6, 5);
    // A raised foot follows the shin, as in a kick.
    const shin = Math.atan2(end.y - mid.y, end.x - mid.x);
    const angle = footY > 60 ? shin + 1.1 : -this.pose.toes * Math.min(1, footY / 14);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    this.limb(ctx, { x: end.x - 5 * c, y: end.y - 5 * s - 2 }, { x: end.x + 15 * c, y: end.y + 15 * s - 3 }, 5, 3.5);
  }

  private paintTorso(ctx: CanvasRenderingContext2D): void {
    const outline = [
      this.onTorso(-8, -12), this.onTorso(16, -11), this.onTorso(42, -17), this.onTorso(BODY.torso, -13),
      this.onTorso(BODY.torso + 9, -4), this.onTorso(BODY.torso + 9, 5), this.onTorso(BODY.torso - 1, 13),
      this.onTorso(40, 15), this.onTorso(16, 9), this.onTorso(-8, 12),
    ];
    this.polygon(ctx, outline);
    // Two coat tails that lag behind the movement.
    const lag = (this.fighter.vx * this.fighter.facing) / FIGHTER.walkSpeed;
    const lift = this.fighter.grounded ? 0 : this.fighter.vy / 60;
    for (const [side, length, delay] of [[-9, 46, 0], [5, 38, 0.8]] as const) {
      const flutter = Math.sin(this.time * 5 + delay * 2) * 3;
      const a = this.onTorso(2, side - 6);
      const b = this.onTorso(2, side + 8);
      this.polygon(ctx, [a, b, { x: b.x - 7 - lag * 20 + flutter, y: b.y - length + lift }, { x: a.x - 7 - lag * 25 + flutter, y: a.y - length + 11 + lift }]);
    }
  }

  /** A hood that ends in a swept-back point. */
  private paintHead(ctx: CanvasRenderingContext2D): void {
    const head = this.headCenter();
    const tilt = this.pose.lean * 0.5 + this.pose.nod;
    const at = (x: number, y: number): Spot => ({
      x: head.x + x * Math.cos(tilt) + y * Math.sin(tilt),
      y: head.y - x * Math.sin(tilt) + y * Math.cos(tilt),
    });
    const c = this.spot(head.x, head.y);
    ctx.beginPath();
    ctx.arc(c.x, c.y, 13.5, 0, TAU);
    ctx.fill();
    this.polygon(ctx, [at(9, 12), at(-2, 17), at(-14, 15), at(-31, 5), at(-17, 1), at(-13, -15), at(6, -15), at(13, -5), at(14, 5)]);
    this.limb(ctx, this.onTorso(BODY.torso - 2), head, 9, 9);
  }

  /** A tapered capsule between two points in pose space. */
  private limb(ctx: CanvasRenderingContext2D, from: Spot, to: Spot, r1: number, r2: number): void {
    const a = this.spot(from.x, from.y);
    const b = this.spot(to.x, to.y);
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.beginPath();
    ctx.arc(a.x, a.y, r1, angle + Math.PI / 2, angle - Math.PI / 2);
    ctx.arc(b.x, b.y, r2, angle - Math.PI / 2, angle + Math.PI / 2);
    ctx.closePath();
    ctx.fill();
  }

  private polygon(ctx: CanvasRenderingContext2D, points: Spot[]): void {
    ctx.beginPath();
    for (const p of points) {
      const s = this.spot(p.x, p.y);
      ctx.lineTo(s.x, s.y);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Scarf

  /** A chain of points that hangs from the neck and blows in the wind. */
  private updateScarf(dt: number): void {
    const neck = this.onTorso(BODY.torso + 6, -8);
    const anchor = this.toWorld(neck.x, neck.y);
    const back = -this.fighter.facing;
    if (this.scarf.length === 0) {
      for (let i = 0; i < SCARF.links; i++) {
        const x = anchor.x + back * i * SCARF.length;
        this.scarf.push({ x, y: anchor.y, px: x, py: anchor.y });
      }
    }
    // Small steps keep the chain steady when a frame is slow.
    const steps = Math.max(1, Math.ceil(dt / 0.012));
    const h = dt / steps;
    const keep = Math.exp(-3.2 * h);
    for (let n = 0; n < steps; n++) {
      this.scarf.forEach((p, i) => {
        const gust = Math.sin(this.time * 3.1 + i * 0.75) * 420 + Math.sin(this.time * 7.3 + i * 1.3) * 180;
        const vx = (p.x - p.px) * keep;
        const vy = (p.y - p.py) * keep;
        [p.px, p.py] = [p.x, p.y];
        p.x += vx + back * 900 * h * h;
        p.y += vy + (430 + gust) * h * h;
      });
      for (let pass = 0; pass < 3; pass++) {
        Object.assign(this.scarf[0], anchor);
        for (let i = 1; i < this.scarf.length; i++) {
          const a = this.scarf[i - 1];
          const b = this.scarf[i];
          const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const fix = (d - SCARF.length) / d;
          b.x -= (b.x - a.x) * fix;
          b.y -= (b.y - a.y) * fix;
        }
      }
    }
  }

  private paintScarf(ctx: CanvasRenderingContext2D): void {
    const upper: Spot[] = [];
    const lower: Spot[] = [];
    const last = this.scarf.length - 1;
    this.scarf.forEach((p, i) => {
      const before = this.scarf[Math.max(0, i - 1)];
      const after = this.scarf[Math.min(last, i + 1)];
      const d = Math.hypot(after.x - before.x, after.y - before.y) || 1;
      const width = 5 + 3.5 * Math.sin((i / last) * Math.PI);
      const nx = (-(after.y - before.y) / d) * width;
      const ny = ((after.x - before.x) / d) * width;
      const x = p.x - this.at.x + CANVAS.x;
      const y = p.y - this.at.y + CANVAS.y;
      upper.push({ x: x + nx, y: y + ny });
      lower.unshift({ x: x - nx, y: y - ny });
    });
    ctx.fillStyle = '#4d0f1e';
    ctx.beginPath();
    for (const p of [...upper, ...lower]) ctx.lineTo(p.x, p.y);
    ctx.closePath();
    ctx.fill();
  }

  // Light

  /** Fills the finished shape with one colour. Drawn slightly offset behind it, this lights the edge. */
  private paintEdge(color: string): void {
    const ctx = this.edge;
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(this.shape.canvas, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  }

  private drawShadow(ctx: CanvasRenderingContext2D): void {
    const height = ARENA.groundY - this.at.y;
    const size = 62 * Math.max(0.45, 1 - height / 420);
    ctx.fillStyle = `rgba(0, 0, 0, ${0.55 * Math.max(0.3, 1 - height / 300)})`;
    ctx.beginPath();
    ctx.ellipse(this.at.x, ARENA.groundY + 3, size, 7, 0, 0, TAU);
    ctx.fill();
  }

  private drawLights(ctx: CanvasRenderingContext2D): void {
    const f = this.fighter;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const head = this.headCenter();
    const eye = this.toWorld(head.x + 7.5, head.y + 0.5);
    const hot = this.element && this.heat > 0.05;
    drawGlow(ctx, hot ? EYES[this.element!] : EYE, eye.x, eye.y, 8 + this.heat * 7, 0.95, 4.5 + this.heat * 3);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(eye.x, eye.y, 3.4, 1.5, 0.2 * f.facing, 0, TAU);
    ctx.fill();

    if (this.guard > 0.03) {
      // A pale shield in front of the arms.
      const center = this.toWorld(4, 118);
      for (const [width, alpha] of [[13, 0.13], [5, 0.35], [1.6, 0.9]]) {
        ctx.strokeStyle = '#ffdcb0';
        ctx.lineWidth = width;
        ctx.globalAlpha = alpha * this.guard;
        ctx.beginPath();
        const middle = f.facing === 1 ? 0 : Math.PI;
        ctx.ellipse(center.x, center.y, 56 + 6 * this.guard, 92, 0, middle - 0.95 * this.guard, middle + 0.95 * this.guard);
        ctx.stroke();
      }
    }
    this.drawSwoosh(ctx);
    ctx.restore();
  }

  // Strike trail

  private updateSwoosh(dt: number): void {
    for (const s of this.swoosh) s.age += dt;
    this.swoosh = this.swoosh.filter((s) => s.age < 0.15);
    const { act, strikes } = this.fighter;
    if (act?.kind !== 'strike' || act.ageMs < FIGHTER.strike.hitMs * 0.6 || act.ageMs > 150) return;
    const p = this.pose;
    const tip = strikes % 2 === 0 ? this.toWorld(p.backFootX, p.backFootY + 6) : this.toWorld(p.backHandX, p.backHandY);
    const before = this.swoosh.at(-1);
    if (!before || Math.hypot(tip.x - before.x, tip.y - before.y) > 3) this.swoosh.push({ ...tip, age: 0 });
  }

  /** One tapered ribbon, widest at the fist or foot. */
  private drawSwoosh(ctx: CanvasRenderingContext2D): void {
    const points = this.swoosh;
    if (points.length < 3) return;
    const last = points.length - 1;
    const fade = 1 - points[last].age / 0.15;
    ctx.fillStyle = '#ffe9cf';
    for (const [width, alpha] of [[17, 0.22], [9, 0.55]]) {
      const lower: Spot[] = [];
      ctx.globalAlpha = alpha * fade;
      ctx.beginPath();
      points.forEach((p, i) => {
        const a = points[Math.max(0, i - 1)];
        const b = points[Math.min(last, i + 1)];
        const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const half = (width / 2) * (i / last);
        const nx = (-(b.y - a.y) / d) * half;
        const ny = ((b.x - a.x) / d) * half;
        ctx.lineTo(p.x + nx, p.y + ny);
        lower.unshift({ x: p.x - nx, y: p.y - ny });
      });
      for (const p of lower) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function mix(a: Spot, b: Spot, t: number): Spot {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

/** Finds the elbow or knee between two joints. `bend` picks which way it points. */
function reach(from: Spot, target: Spot, l1: number, l2: number, bend: 1 | -1): { mid: Spot; end: Spot } {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const d = Math.max(Math.abs(l1 - l2) + 1, Math.min(l1 + l2 - 0.5, Math.hypot(dx, dy)));
  const angle = Math.atan2(dy, dx);
  const inner = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d));
  return {
    mid: { x: from.x + Math.cos(angle + bend * inner) * l1, y: from.y + Math.sin(angle + bend * inner) * l1 },
    end: { x: from.x + Math.cos(angle) * d, y: from.y + Math.sin(angle) * d },
  };
}
