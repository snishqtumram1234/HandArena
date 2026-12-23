import type { Pose } from './poses';
import { mixColor } from './scenery/paint';
import type { Scenery } from './scenery/paint';

export interface Spot {
  x: number;
  y: number;
}

type Light = Scenery['light'];
type Material = 'cloth' | 'wrap' | 'leather' | 'metal' | 'trim' | 'skin' | 'accent' | 'shade';
type Tones = Record<Material, { lit: string; base: string; dark: string; bounce: string }>;

export interface Look {
  kind: 'shadow' | 'demon';
  colors: Record<Material, string>;
}

/** Bone lengths. */
const BONE = { torso: 60, upperArm: 37, foreArm: 38, thigh: 47, shin: 45, ankle: 7 };

/** Outline of a limb: [how far along, width in front, width behind]. */
type Profile = ReadonlyArray<readonly [number, number, number]>;
const THIGH: Profile = [[-0.12, 9, 11], [0.05, 13, 15], [0.35, 14.5, 13.5], [0.7, 11.5, 10.5], [1, 9, 8.5], [1.12, 6, 5]];
const TROUSER: Profile = [[-0.1, 7, 7], [0.08, 9.5, 9.5], [0.3, 9.5, 12], [0.46, 9, 11], [0.54, 6, 7]];
const BOOT: Profile = [[0.38, 7, 9.5], [0.46, 8, 11], [0.7, 6.5, 8.5], [0.92, 5.5, 6], [1.1, 6, 6]];
const UPPER_ARM: Profile = [[-0.18, 6, 7], [0.02, 10.5, 11], [0.3, 10, 9.5], [0.6, 9, 7.5], [0.92, 6.5, 6.5], [1.1, 4.5, 5]];
const FOREARM: Profile = [[-0.12, 5, 5.5], [0.1, 7.5, 7.5], [0.35, 7.5, 8], [0.75, 5.5, 5.5], [1, 4.4, 4.4]];
const BRACER: Profile = [[0.24, 8, 8.8], [0.3, 8.8, 9.6], [0.55, 7.4, 7.8], [0.84, 6, 6], [0.88, 5.2, 5.2]];

/** Works out how each material looks in this light. Do it once per arena, not per frame. */
export function lightTones(look: Look, light: Light): { near: Tones; far: Tones } {
  const make = (shade: number): Tones => {
    const tones = {} as Tones;
    for (const [name, color] of Object.entries(look.colors) as Array<[Material, string]>) {
      const c = mixColor(color, '#06040a', shade);
      tones[name] = {
        lit: mixColor(c, light.color, (name === 'metal' ? 0.72 : 0.46) * (1 - shade * 0.6)),
        base: c,
        dark: mixColor(c, '#040308', 0.72),
        bounce: mixColor(c, light.fill, 0.4 * (1 - shade)),
      };
    }
    return tones;
  };
  return { near: make(0), far: make(0.45) };
}

interface Part {
  path: Path2D;
  fill: string | CanvasGradient;
  /** Set for a detail line instead of a filled shape. */
  width?: number;
}

/** Everything the figure needs besides its pose. */
export interface Motion {
  facing: 1 | -1;
  time: number;
  /** How far loose cloth trails behind, and how much it lifts. */
  lag: number;
  lift: number;
}

/** One frame of a fighter: shaded body parts from back to front, plus their joined outline. */
export class Body {
  readonly outline = new Path2D();
  private readonly parts: Part[] = [];
  private tones: Tones;

  constructor(
    private readonly ctx: CanvasRenderingContext2D, private readonly pose: Pose, private readonly look: Look,
    private readonly light: Light, shades: { near: Tones; far: Tones }, private readonly motion: Motion,
  ) {
    const p = pose;
    this.tones = shades.far;
    this.arm(onTorso(p, BONE.torso - 7, -8), p.backHandX, p.backHandY);
    this.leg(p.hipX - 5, p.backFootX, p.backFootY);
    this.tones = shades.near;
    this.coat(-12, 5, 47, 0);
    this.torso();
    this.leg(p.hipX + 4, p.frontFootX, p.frontFootY);
    this.coat(1, 15, 37, 0.9);
    this.belt();
    this.head();
    this.arm(onTorso(p, BONE.torso - 7, 1), p.frontHandX, p.frontHandY);
  }

  paint(): void {
    const { ctx } = this;
    ctx.lineCap = 'round';
    for (const { path, fill, width } of this.parts) {
      if (width) {
        ctx.strokeStyle = fill;
        ctx.lineWidth = width;
        ctx.stroke(path);
      } else {
        ctx.fillStyle = fill;
        ctx.fill(path);
      }
    }
  }

  // Parts

  private leg(hipX: number, footX: number, footY: number): void {
    const hip = { x: hipX, y: this.pose.hipY };
    const { mid, end } = reach(hip, { x: footX, y: footY + BONE.ankle }, BONE.thigh, BONE.shin, 1);
    this.foot(mid, end, footY);
    this.limb('cloth', mid, end, TROUSER);
    this.limb('cloth', hip, mid, THIGH);
    for (const [t, from, to] of [[0.62, 8, -4], [0.8, 8, -6], [0.94, 6, -7]]) this.fold(hip, mid, t, from, to);
    this.limb('leather', mid, end, BOOT);
    for (const t of [0.52, 0.66, 0.8]) this.fold(mid, end, t, 6.5, -7.5, 'accent');
    if (this.look.kind === 'demon') {
      // Plates over the thigh and knee.
      this.limb('metal', hip, mid, [[0.2, 13, -2], [0.3, 16.5, 0], [0.62, 14, 0], [0.72, 10, -3]]);
      this.limb('metal', mid, end, [[-0.16, 7, 2], [-0.04, 12, 4], [0.14, 11, 3], [0.24, 7, 0]]);
      this.fold(hip, mid, 0.66, 13, 1, 'trim');
    } else {
      // Cloth wound around the thigh.
      this.limb('wrap', hip, mid, [[0.42, 14, 13], [0.46, 14.4, 13.4], [0.6, 13, 12], [0.63, 12.4, 11.4]]);
    }
  }

  private foot(knee: Spot, ankle: Spot, height: number): void {
    // A raised foot follows the shin, as in a kick.
    const shin = Math.atan2(ankle.y - knee.y, ankle.x - knee.x);
    const angle = height > 60 ? shin + 1.1 : -this.pose.toes * Math.min(1, height / 14);
    const at = turned(ankle, angle);
    this.shape('leather', [at(-8, 5), at(3, 6), at(11, 1), at(19, -2.5), at(21, -6), at(18, -8), at(-7, -8), at(-10, -3)], [at(-8, -1), at(18, -4)], 8);
    this.shape('shade', [at(-9, -5), at(20, -5.4), at(20, -8), at(-8, -8)], [at(-8, -6), at(18, -6)], 3, true);
  }

  private arm(shoulder: Spot, handX: number, handY: number): void {
    const { mid, end } = reach(shoulder, { x: handX, y: handY }, BONE.upperArm, BONE.foreArm, -1);
    const demon = this.look.kind === 'demon';
    this.limb('skin', mid, end, FOREARM);
    this.limb(demon ? 'skin' : 'cloth', shoulder, mid, UPPER_ARM);
    if (demon) this.fold(shoulder, mid, 0.55, 7, 1);
    else for (const [t, from, to] of [[0.55, 7, -2], [0.75, 6, -5], [0.9, 5, -6]]) this.fold(shoulder, mid, t, from, to);
    this.limb(demon ? 'metal' : 'leather', mid, end, BRACER);
    for (const t of [0.36, 0.76]) this.fold(mid, end, t, 7, -7, demon ? 'trim' : 'accent');
    this.fist(mid, end);
    if (demon) {
      // Three overlapping shoulder plates.
      this.limb('metal', shoulder, mid, [[0.3, 9, 9], [0.36, 12.5, 12.5], [0.56, 11, 11], [0.6, 8, 8]]);
      this.limb('metal', shoulder, mid, [[0.02, 11, 11], [0.1, 14, 14], [0.38, 13, 13], [0.43, 9, 9]]);
      this.limb('metal', shoulder, mid, [[-0.36, 5, 5], [-0.22, 13, 13], [0.08, 15.5, 15.5], [0.2, 12, 12]]);
      for (const t of [0.14, 0.38, 0.55]) this.fold(shoulder, mid, t, 11, -11, 'trim');
    } else {
      this.limb('leather', shoulder, mid, [[-0.3, 5, 5], [-0.18, 10.5, 11], [0.1, 12.5, 12.5], [0.26, 9, 9]]);
      this.fold(shoulder, mid, 0.17, 9.5, -9.5, 'trim');
    }
  }

  private fist(elbow: Spot, wrist: Spot): void {
    const at = turned(wrist, Math.atan2(wrist.y - elbow.y, wrist.x - elbow.x));
    this.shape('wrap', [at(-7, 4.8), at(1, 6), at(8, 6.2), at(11, 3), at(11, -3.5), at(7, -6.4), at(0, -5.4), at(-7, -4.6)], [at(-6, 0), at(10, 0)], 6.5);
    // Finger gaps and the thumb across them.
    for (const y of [3, 0.2, -2.6]) this.line('shade', [at(5.5, y), at(10.4, y)], 0.9);
    this.shape('skin', [at(1, -1), at(7, -1.5), at(8.5, -4), at(5, -6), at(0, -4.5)], [at(0, -3), at(8, -3)], 3);
  }

  private torso(): void {
    const p = this.pose;
    const t = (along: number, side: number) => onTorso(p, along, side);
    const axis: [Spot, Spot] = [t(0, 0), t(BONE.torso, 0)];
    // Neck first, so the collar covers it.
    this.limb('skin', t(BONE.torso - 4, 0), headCenter(p), [[0, 7.5, 8.5], [0.4, 6, 7.5], [0.9, 6, 8]]);
    this.shape('cloth', [
      t(-9, -11), t(4, -13), t(18, -11.5), t(34, -15.5), t(48, -18), t(58, -15), t(65, -7),
      t(65, 6), t(58, 13), t(48, 16.5), t(36, 16), t(20, 11), t(4, 11), t(-9, 12),
    ], axis, 17);
    // Cloth pulled toward the belt.
    this.line('shade', [t(34, -11), t(22, -4), t(12, -6)], 1.3);
    this.line('shade', [t(30, 11), t(20, 5), t(12, 6)], 1.3);
    if (this.look.kind === 'demon') {
      this.shape('metal', [t(26, -13), t(40, -17.5), t(56, -15), t(62, -6), t(61, 7), t(50, 18.5), t(38, 18), t(26, 12)], axis, 18);
      this.line('trim', [t(27, -12), t(24, 1), t(27, 12)], 1.8);
      this.line('trim', [t(60, 5), t(48, 8), t(28, 6)], 1.3);
      for (const [a, s] of [[34, 13], [43, 14.5], [52, 13]]) this.line('shade', [t(a, s), t(a + 1, -9)], 1.1);
      // Waist plates below the chest.
      this.shape('leather', [t(10, -13), t(25, -12), t(25, 12), t(10, 12)], axis, 13);
      for (const s of [-7, -1, 5]) this.line('shade', [t(11, s), t(24, s)], 1);
    } else {
      // A crossed jacket with a leather strap.
      this.shape('wrap', [t(64, -2), t(58, 9), t(38, 14.5), t(16, 9), t(10, 2), t(30, 6), t(50, 3)], axis, 15);
      this.line('trim', [t(62, 0), t(48, 5), t(30, 7), t(12, 3)], 1.2);
      this.shape('leather', [t(62, 8), t(57, 12.5), t(12, -12), t(17, -13)], axis, 15, true);
      const buckle = t(38, 0);
      this.shape('metal', [offset(buckle, -3, -3.5), offset(buckle, 3.5, -3), offset(buckle, 3, 3.5), offset(buckle, -3.5, 3)], axis, 6, true);
    }
    this.shape('accent', [t(56, -13), t(66, -9), t(71, 0), t(66, 9), t(58, 11), t(57, 0)], axis, 13);
    this.line('shade', [t(59, -9), t(62, 0), t(61, 8)], 1);
  }

  private belt(): void {
    const t = (along: number, side: number) => onTorso(this.pose, along, side);
    const axis: [Spot, Spot] = [t(0, 0), t(20, 0)];
    this.shape('accent', [t(1, -13.5), t(11, -13), t(12, 0), t(11, 12.5), t(1, 12.5), t(-1, 0)], axis, 14);
    this.line('shade', [t(5, -12), t(6, 0), t(5, 11.5)], 1);
    const knot = t(6, 9);
    this.shape('trim', [offset(knot, -4.5, 0), offset(knot, 0, 5), offset(knot, 4.5, 0), offset(knot, 0, -5)], axis, 6);
  }

  /** One panel of the long coat, which trails behind the movement. */
  private coat(from: number, to: number, length: number, delay: number): void {
    const { time, lag, lift } = this.motion;
    const flutter = Math.sin(time * 4.4 + delay * 2) * 2.6;
    const t = (along: number, side: number) => onTorso(this.pose, along, side);
    const [a, b] = [t(5, from), t(5, to)];
    const low = (p: Spot, share: number, spread: number): Spot => ({
      x: p.x - (4 + lag * 24) * share ** 1.4 + flutter * share + spread * share, y: Math.max(1, p.y - length * share + lift * share),
    });
    this.shape('cloth', [a, b, low(b, 0.5, 3), low(b, 0.92, 4), low(b, 1, 0), low(a, 1.12, -2), low(a, 1.05, -5), low(a, 0.5, -3)], [a, low(a, 1, 0)], 13);
    const middle = mix(a, b, 0.5);
    this.line('shade', [low(middle, 0.2, 0), low(middle, 0.6, 1), low(middle, 0.98, 0)], 1.4);
    this.line('trim', [low(b, 0.95, 2), low(a, 1.07, -3)], 1.3);
  }

  private head(): void {
    const head = headCenter(this.pose);
    const at = turned(head, -this.pose.lean * 0.5 - this.pose.nod);
    if (this.look.kind === 'shadow') {
      this.shape('skin', [at(-8, 9), at(6, 10), at(11, 4), at(12.5, 0), at(11, -7), at(5, -13), at(-6, -10)], undefined, 13);
      // Shadow under the hood, then a mask over nose and mouth.
      this.shape('shade', [at(-9, 12), at(7, 11), at(11.5, 5), at(9, 2.8), at(-2, 3.5), at(-6, -8)], undefined, 13);
      this.shape('accent', [at(-7, -2), at(4, 0), at(12.5, -0.5), at(13.8, -4), at(11, -10), at(5, -14), at(-7, -12)], undefined, 12);
      this.line('shade', [at(-3, -4), at(4, -6), at(11, -5)], 0.9);
      this.line('shade', [at(-3, -8), at(4, -9.5), at(9.5, -9.5)], 0.9);
      this.shape('cloth', [
        at(12.5, 7), at(9, 13), at(0, 17), at(-10, 15), at(-18, 9), at(-24, 3), at(-16, -3), at(-14, -13), at(-6, -17),
        at(1, -14), at(-3, -6), at(-3, 3), at(2, 8), at(8, 8.5),
      ], undefined, 16);
      this.line('trim', [at(12, 7.8), at(4, 8.2), at(-2, 4), at(-3, -5), at(0, -12.5)], 1.2);
      this.line('shade', [at(-6, 13), at(-12, 5), at(-10, -9)], 1.2);
      return;
    }
    // Horned war mask: far horn, helmet, face plate, near horn.
    this.shape('trim', [at(4, 9), at(14, 9), at(24, 13), at(29, 23), at(28, 36), at(28, 36), at(22, 25), at(15, 18), at(4, 15)], undefined, 14);
    this.shape('cloth', [at(-9, 13), at(-17, 4), at(-22, -8), at(-17, -16), at(-8, -13), at(-3, 0)], undefined, 12);
    this.shape('leather', [at(10, 7), at(5, 13.5), at(-5, 14.5), at(-13, 8), at(-14, -3), at(-9, -11), at(0, -8), at(6, 0)], undefined, 14);
    this.shape('metal', [at(3, 9), at(12, 7.5), at(14.5, 3.5), at(12.5, 1), at(17, -3.5), at(14.5, -6.5), at(13, -12), at(7, -16.5), at(-1, -11), at(-4, -2)], undefined, 13);
    this.shape('shade', [at(4, 3.4), at(12.8, 3.8), at(11.5, -0.6), at(5, -0.4)], undefined, 4);
    this.shape('shade', [at(3, -7.4), at(13.5, -6.8), at(11.5, -11), at(4, -11)], undefined, 4, true);
    for (const x of [5.5, 8.2, 11]) this.shape('trim', [at(x, -7), at(x + 2.2, -7), at(x + 1.2, -10.4)], undefined, 3, true);
    this.line('trim', [at(1, 8), at(8, 5.5), at(14, 5)], 1.6);
    this.shape('trim', [at(-4, 7), at(-16, 6), at(-28, 11), at(-36, 23), at(-35, 41), at(-35, 41), at(-28, 28), at(-20, 20), at(-9, 16), at(-2, 14)], undefined, 17);
    for (const [x, y] of [[-11, 11], [-17, 13], [-23, 17], [-28, 22]]) this.line('shade', [at(x - 2.5, y - 4.5), at(x + 2, y + 4)], 1);
  }

  // Drawing helpers

  private limb(material: Material, from: Spot, to: Spot, profile: Profile): void {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const length = Math.hypot(dx, dy) || 1;
    // The front of a hanging limb is the way the fighter looks.
    const [nx, ny] = [-dy / length, dx / length];
    const edge = (t: number, side: number): Spot => ({ x: from.x + dx * t + nx * side, y: from.y + dy * t + ny * side });
    const front = profile.map(([t, f]) => edge(t, f));
    const back = profile.map(([t, , b]) => edge(t, -b)).reverse();
    this.shape(material, [...front, ...back], [from, to], Math.max(...profile.map(([, f, b]) => Math.max(f, b))));
  }

  /** A line across a limb: a crease in cloth, a strap or a trim. */
  private fold(from: Spot, to: Spot, t: number, front: number, back: number, material: Material = 'shade'): void {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const length = Math.hypot(dx, dy) || 1;
    const at = (side: number, along: number): Spot => ({
      x: from.x + dx * t + (-dy * side + dx * along) / length, y: from.y + dy * t + (dx * side + dy * along) / length,
    });
    this.line(material, [at(front, 0), at((front + back) / 2, 2.2), at(back, 0)], material === 'shade' ? 1.1 : 1.6);
  }

  /** From pose space (x forward, y up) to drawing space around the feet. */
  private spot({ x, y }: Spot): Spot {
    return { x: x * this.motion.facing, y: -y };
  }

  private line(material: Material, points: Spot[], width: number): void {
    const path = new Path2D();
    const s = points.map((p) => this.spot(p));
    path.moveTo(s[0].x, s[0].y);
    if (s.length === 2) path.lineTo(s[1].x, s[1].y);
    for (let i = 1; i + 1 < s.length; i++) {
      const last = i + 2 === s.length;
      const to = last ? s[i + 1] : mix(s[i], s[i + 1], 0.5);
      path.quadraticCurveTo(s[i].x, s[i].y, to.x, to.y);
    }
    this.parts.push({ path, fill: material === 'shade' ? '#030206' : this.tones[material].lit, width });
  }

  /** A closed shape, lit like a cylinder around `axis`, or like a ball without one. */
  private shape(material: Material, points: Spot[], axis: [Spot, Spot] | undefined, half: number, sharp = false): void {
    const s = points.map((p) => this.spot(p));
    let area = 0;
    s.forEach((p, i) => {
      const next = s[(i + 1) % s.length];
      area += p.x * next.y - next.x * p.y;
    });
    // All shapes wind the same way, or overlaps would cut holes in the outline.
    if (area < 0) s.reverse();
    const path = new Path2D();
    if (sharp) {
      for (const p of s) path.lineTo(p.x, p.y);
    } else {
      const start = mix(s.at(-1)!, s[0], 0.5);
      path.moveTo(start.x, start.y);
      s.forEach((p, i) => {
        const to = mix(p, s[(i + 1) % s.length], 0.5);
        path.quadraticCurveTo(p.x, p.y, to.x, to.y);
      });
    }
    path.closePath();
    this.outline.addPath(path);

    let normal = { x: this.light.x, y: -this.light.y };
    let center = { x: 0, y: 0 };
    let facing = 1;
    if (axis) {
      const [a, b] = [this.spot(axis[0]), this.spot(axis[1])];
      const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const across = { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
      const dot = across.x * normal.x + across.y * normal.y;
      facing = Math.min(1, Math.abs(dot));
      normal = dot < 0 ? { x: -across.x, y: -across.y } : across;
      center = mix(a, b, 0.5);
    } else {
      for (const p of s) center = { x: center.x + p.x / s.length, y: center.y + p.y / s.length };
    }
    const g = this.ctx.createLinearGradient(center.x + normal.x * half, center.y + normal.y * half, center.x - normal.x * half, center.y - normal.y * half);
    const tone = this.tones[material];
    g.addColorStop(0, tone.lit);
    g.addColorStop(0.16 + facing * 0.24, tone.base);
    g.addColorStop(0.8, tone.dark);
    g.addColorStop(1, tone.bounce);
    this.parts.push({ path, fill: g });
  }
}

/** A point on the torso line, `along` units above the hips. */
export function onTorso({ hipX, hipY, lean }: Pose, along: number, side = 0): Spot {
  return { x: hipX + Math.sin(lean) * along + Math.cos(lean) * side, y: hipY + Math.cos(lean) * along - Math.sin(lean) * side };
}

export function headCenter(pose: Pose): Spot {
  const neck = onTorso(pose, BONE.torso + 5);
  const tilt = pose.lean * 0.5 + pose.nod;
  return { x: neck.x + Math.sin(tilt) * 17 + 2, y: neck.y + Math.cos(tilt) * 17 };
}

/** Local coordinates around a point, turned by an angle. */
function turned(origin: Spot, angle: number): (x: number, y: number) => Spot {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return (x, y) => ({ x: origin.x + x * c - y * s, y: origin.y + x * s + y * c });
}

const offset = (p: Spot, x: number, y: number): Spot => ({ x: p.x + x, y: p.y + y });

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
