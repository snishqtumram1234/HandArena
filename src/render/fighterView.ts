import { ARENA, FIGHT, FIGHTER } from '../config';
import type { GameEvent } from '../game/events';
import type { Fighter } from '../game/fighter';
import { Body, headCenter, lightTones, onTorso } from './body';
import type { Look as BodyLook, Spot } from './body';
import { blendPose, blendRate, stance, targetPose } from './poses';
import type { Scenery } from './scenery/paint';
import { LIGHT, drawGlow, glow } from './sprites';

type Element = keyof typeof LIGHT;

const SCARF = { links: 10, length: 10 };
const EDGE: Record<Element, string> = { fire: '#ff8a2a', lightning: '#5cb8ff', blackhole: '#b070ff' };
const CAST_ELEMENT: Partial<Record<GameEvent['type'], Element>> = {
  'fire-cast': 'fire', 'bolt-warning': 'lightning', 'bolt-strike': 'lightning', 'orb-release': 'blackhole',
};
const EYES: Record<Element, HTMLCanvasElement> = {
  fire: glow('#fff3d0', '#ff8a2acc'), lightning: glow('#ffffff', '#5cb8ffcc'), blackhole: glow('#ffffff', '#b070ffcc'),
};
const TAU = Math.PI * 2;
/** Room around the feet for the body, its scarf and raised arms. */
const SHEET = { half: 200, up: 265, down: 35, scale: 1.25 };

/**
 * A small canvas that the processor draws, not the graphics chip. Hand tracking
 * needs that chip, and the many small body shapes would slow it down.
 */
function softCanvas(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d', { willReadFrequently: true })!;
}

export interface Look extends BodyLook {
  scarf: [dark: string, light: string];
  eye: HTMLCanvasElement;
}

/** A hooded shadow warrior in dark cloth. */
export const PLAYER_LOOK: Look = {
  kind: 'shadow', scarf: ['#4a0a16', '#b3202f'], eye: glow('#ffffff', '#ffd9a0cc'),
  colors: { cloth: '#20222e', wrap: '#34343f', leather: '#2e1f1a', metal: '#6e737c', trim: '#8a6a3a', skin: '#7a4f38', accent: '#5e1420', shade: '#07060a' },
};
/** A horned demon in black plate. */
export const OPPONENT_LOOK: Look = {
  kind: 'demon', scarf: ['#07282c', '#1c7078'], eye: glow('#ffe0d8', '#ff3b2acc'),
  colors: { cloth: '#1c1a20', wrap: '#2b2528', leather: '#241a1a', metal: '#363b44', trim: '#8f8064', skin: '#54423f', accent: '#123f45', shade: '#070508' },
};

/** Draws a fighter: a dark, shaded body with lit edges, glowing eyes and a trailing scarf. */
export class FighterView {
  private readonly pose = stance();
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

  private readonly sheet = softCanvas(SHEET.half * 2 * SHEET.scale, (SHEET.up + SHEET.down) * SHEET.scale);
  private readonly shade = softCanvas(SHEET.half * 2, 60);
  /** Shortest time between two drawings of the body. Its place is always up to date. */
  redrawSeconds = 0;
  private drawnAt = -Infinity;
  private eye: Spot = { x: 0, y: 0 };
  private light!: Scenery['light'];
  private tones!: ReturnType<typeof lightTones>;

  constructor(private readonly fighter: Fighter, private readonly look: Look, light: Scenery['light']) {
    this.setLight(light);
    this.lastX = fighter.x;
    this.at = { x: fighter.x, y: fighter.y };
  }

  setLight(light: Scenery['light']): void {
    this.light = light;
    this.drawnAt = -Infinity;
    this.tones = lightTones(this.look, light);
  }

  /** `aheadSeconds` is the time since the last fixed game update. */
  update(dt: number, events: GameEvent[], aheadSeconds: number): void {
    const f = this.fighter;
    this.time += dt;
    this.at = { x: f.x + f.vx * aheadSeconds, y: Math.min(ARENA.groundY, f.y + (f.grounded ? 0 : f.vy * aheadSeconds)) };
    if (Math.abs(f.x - this.lastX) > 150) this.scarf = [];
    this.walked += (f.x - this.lastX) * f.facing;
    this.lastX = f.x;
    blendPose(this.pose, targetPose(f, this.time, this.walked), blendRate(f), dt);

    this.heat = Math.max(0, this.heat - dt * 1.4);
    for (const event of events) {
      const element = event.by === f.id ? CAST_ELEMENT[event.type] : undefined;
      if (element) [this.element, this.heat] = [element, 1];
    }
    if (f.charge > 0) [this.element, this.heat] = ['blackhole', Math.max(this.heat, f.charge)];
    this.guard += ((f.blocking ? 1 : 0) - this.guard) * (1 - Math.exp(-dt * 18));

    this.updateScarf(dt);
    this.updateSwoosh(dt);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    const { sheet, shade, at } = this;
    if (this.time - this.drawnAt >= this.redrawSeconds) this.redraw();
    this.drawShadow(ctx, shade.canvas);
    ctx.drawImage(sheet.canvas, at.x - SHEET.half, at.y - SHEET.up, SHEET.half * 2, SHEET.up + SHEET.down);
    this.drawLights(ctx);
  }

  /** Draws the body and its shadow onto their own small canvases. */
  private redraw(): void {
    this.drawnAt = this.time;
    const { facing, stunMs, vx, vy, grounded } = this.fighter;
    const { sheet, shade } = this;
    const head = headCenter(this.pose);
    this.eye = { x: (head.x + 7.5) * facing, y: -head.y - 0.5 };
    sheet.setTransform(1, 0, 0, 1, 0, 0);
    sheet.clearRect(0, 0, sheet.canvas.width, sheet.canvas.height);
    const body = new Body(sheet, this.pose, this.look, this.light, this.tones, {
      facing, time: this.time, lag: (vx * facing) / FIGHTER.walkSpeed, lift: grounded ? 0 : vy / 60,
    });
    // The light comes from behind, so the shadow falls toward the viewer.
    shade.setTransform(1, 0, 0, 1, 0, 0);
    shade.clearRect(0, 0, shade.canvas.width, shade.canvas.height);
    shade.setTransform(1, 0, this.light.x * 0.55, -0.2, SHEET.half, 0);
    shade.fill(body.outline);

    const scarf = this.scarfPath();
    const place = (dx = 0, dy = 0) => sheet.setTransform(SHEET.scale, 0, 0, SHEET.scale, (SHEET.half + dx) * SHEET.scale, (SHEET.up + dy) * SHEET.scale);
    // The same shape in a light colour, slightly offset behind the body, lights its edge.
    const paint = (color: string, alpha: number, dx = 0, dy = 0) => {
      place(dx, dy);
      sheet.globalAlpha = Math.min(1, alpha);
      sheet.fillStyle = color;
      sheet.fill(scarf);
      sheet.fill(body.outline);
      sheet.globalAlpha = 1;
    };
    paint(this.light.color, 0.75, this.light.x * 1.5, -this.light.y * 1.5);
    const glowing = this.element && this.heat > 0;
    if (glowing) {
      paint(EDGE[this.element!], this.heat * 1.2, 2.6 * facing, -1.6);
      paint(EDGE[this.element!], this.heat * 1.2, -1.2 * facing, -1.2);
    }
    place();
    const cloth = sheet.createLinearGradient(0, -170, 0, -110);
    cloth.addColorStop(0, this.look.scarf[1]);
    cloth.addColorStop(1, this.look.scarf[0]);
    sheet.fillStyle = cloth;
    sheet.fill(scarf);
    // A fold along the middle gives the cloth some depth.
    sheet.beginPath();
    for (const p of this.scarf) sheet.lineTo(p.x - this.at.x, p.y - this.at.y + 1.5);
    sheet.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    sheet.lineWidth = 3;
    sheet.stroke();
    body.paint();
    // Magic in the hands shines on the whole body.
    if (glowing) paint(EDGE[this.element!], this.heat * 0.16);
    // A short pale flash marks the hit.
    if (stunMs > 0) paint('#fff0d8', 0.65 * (stunMs / FIGHT.stunMs) ** 3);
  }

  private toWorld(x: number, y: number): Spot {
    return { x: this.at.x + x * this.fighter.facing, y: this.at.y - y };
  }

  // Scarf

  /** A chain of points that hangs from the neck and blows in the wind. */
  private updateScarf(dt: number): void {
    const neck = onTorso(this.pose, 66, -8);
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
        p.y = Math.min(ARENA.groundY, p.y + vy + (430 + gust) * h * h);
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

  private scarfPath(): Path2D {
    const path = new Path2D();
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
      const x = p.x - this.at.x;
      const y = p.y - this.at.y;
      upper.push({ x: x + nx, y: y + ny });
      lower.unshift({ x: x - nx, y: y - ny });
    });
    for (const p of [...upper, ...lower]) path.lineTo(p.x, p.y);
    path.closePath();
    return path;
  }

  // Light

  private drawShadow(ctx: CanvasRenderingContext2D, picture: HTMLCanvasElement): void {
    const height = ARENA.groundY - this.at.y;
    const size = 62 * Math.max(0.45, 1 - height / 420);
    const alpha = Math.max(0.3, 1 - height / 300);
    ctx.globalAlpha = 0.34 * alpha;
    ctx.drawImage(picture, this.at.x - SHEET.half - this.light.x * 0.55 * height, ARENA.groundY + 1 + height * 0.2);
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(0, 0, 0, ${0.5 * alpha})`;
    ctx.beginPath();
    ctx.ellipse(this.at.x, ARENA.groundY + 2, size, 7, 0, 0, TAU);
    ctx.fill();
  }

  private drawLights(ctx: CanvasRenderingContext2D): void {
    const f = this.fighter;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const eye = { x: this.at.x + this.eye.x, y: this.at.y + this.eye.y };
    const hot = this.element && this.heat > 0.05;
    const awake = f.state !== 'down';
    if (awake) drawGlow(ctx, hot ? EYES[this.element!] : this.look.eye, eye.x, eye.y, 8 + this.heat * 7, 0.95, 4.5 + this.heat * 3);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(eye.x, eye.y, 3.4, 1.5, 0.2 * f.facing, 0, TAU);
    if (awake) ctx.fill();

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
