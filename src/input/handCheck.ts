import { CHECK, GESTURE } from '../config';
import { FingerReader, powerShape, reaches } from './gestures';
import type { FingerLimits, Shape } from './gestures';
import type { Point } from './landmarks';

/** The two jobs a hand can have. */
export type Role = 'move' | 'power';
export type CheckShape = Exclude<Shape, 'other'>;

interface Sample {
  reach: number[];
  at: number;
}

interface CheckStep {
  role: Role;
  shape: CheckShape;
  /** The first round teaches the game, the second one tests what it learned. */
  round: 1 | 2;
  samples: Sample[];
}

export interface GestureScore {
  role: Role;
  shape: CheckShape;
  /** Share of frames read correctly, 0 to 1. */
  score: number;
}

export interface CheckResult {
  scores: GestureScore[];
  /** Average over all gestures with the settings from before the check. */
  before: number;
  after: number;
  /** What each hand should use from now on. */
  limits: Record<Role, FingerLimits[]>;
  /** Hands whose settings changed. */
  changed: Role[];
  tracksPerSecond: number;
}

/** Which fingers each gesture raises: index, middle, ring, pinky. */
export const RAISED: Record<CheckShape, readonly boolean[]> = {
  fist: [false, false, false, false],
  point: [true, false, false, false],
  two: [true, true, false, false],
  three: [true, true, true, false],
  open: [true, true, true, true],
};

/** The order differs between rounds, so the player answers the picture and not a habit. */
const ORDER: ReadonlyArray<[Role, 1 | 2, readonly CheckShape[]]> = [
  ['move', 1, ['point', 'two', 'three', 'fist', 'open']],
  ['power', 1, ['point', 'open', 'two', 'fist']],
  ['move', 2, ['three', 'point', 'open', 'two', 'fist']],
  ['power', 2, ['two', 'fist', 'open', 'point']],
];

/** Asks for every gesture twice and works out finger limits that fit the player's hands. */
export class HandCheck {
  readonly steps: CheckStep[] = ORDER.flatMap(([role, round, shapes]) =>
    shapes.map((shape) => ({ role, shape, round, samples: [] })),
  );
  index = 0;
  /** Time spent on this step with the hand in view. */
  private stepMs = 0;
  private lastAt: number | null = null;
  private totalMs = 0;
  private updates = 0;

  constructor(private readonly current: Record<Role, FingerLimits[]>) {}

  /** Null when every step is done. */
  get step(): CheckStep | null {
    return this.steps[this.index] ?? null;
  }

  /** True while this gesture is being measured and must be held. */
  get measuring(): boolean {
    return this.stepMs >= CHECK.prepareMs;
  }

  /** 0 to 1 over the whole check. */
  get progress(): number {
    return (this.index + this.stepMs / (CHECK.prepareMs + CHECK.measureMs)) / this.steps.length;
  }

  /** Call once per tracking result. The clock stands still while the hand is out of view. */
  update(hands: Record<Role, Point[] | null>, now: number): void {
    const { step } = this;
    if (!step) return;
    const passed = this.lastAt === null ? 0 : now - this.lastAt;
    if (this.lastAt !== null) this.updates++;
    this.lastAt = now;
    this.totalMs += passed;

    const points = hands[step.role];
    if (!points) return;
    this.stepMs += Math.min(passed, CHECK.maxGapMs);
    if (this.measuring) step.samples.push({ reach: reaches(points), at: now });
    if (this.stepMs >= CHECK.prepareMs + CHECK.measureMs) {
      this.index++;
      this.stepMs = 0;
    }
  }

  result(): CheckResult {
    const limits = { ...this.current };
    const changed: Role[] = [];
    let before = 0;
    const scores: GestureScore[] = [];
    for (const role of ['move', 'power'] as const) {
      const [first, second] = [1, 2].map((round) => this.steps.filter((s) => s.role === role && s.round === round));
      const learned = learnLimits(first, this.current[role]);
      const old = second.map((s) => score(s, this.current[role]));
      const fresh = second.map((s) => score(s, learned));
      const better = sum(fresh) > sum(old);
      if (better) {
        limits[role] = learned;
        changed.push(role);
      }
      before += sum(old);
      second.forEach(({ shape }, i) => scores.push({ role, shape, score: (better ? fresh : old)[i] }));
    }
    return {
      scores,
      before: before / scores.length,
      after: sum(scores.map((s) => s.score)) / scores.length,
      limits,
      changed,
      tracksPerSecond: this.totalMs > 0 ? (this.updates * 1000) / this.totalMs : 0,
    };
  }
}

/** For each finger, puts the limit halfway between where it was raised and where it was folded. */
function learnLimits(steps: CheckStep[], fallback: FingerLimits[]): FingerLimits[] {
  return fallback.map((old, finger) => {
    const values = (raised: boolean) =>
      steps.filter((s) => s.samples.length && RAISED[s.shape][finger] === raised).map((s) => s.samples.map((x) => x.reach[finger]));
    const [up, down] = [values(true), values(false)];
    if (!up.length || !down.length) return old;
    // The hardest gestures decide, for example a ring finger that lifts the pinky with it.
    let high = Math.min(...up.map(median));
    let low = Math.max(...down.map(median));
    if (high - low < CHECK.minGap) {
      // One gesture was probably shown wrong, so trust the majority instead.
      high = median(up.flat());
      low = median(down.flat());
    }
    const gap = high - low;
    if (gap < CHECK.minGap) return old;
    const middle = (high + low) / 2;
    return { up: middle + gap * CHECK.hysteresis, down: middle - gap * CHECK.hysteresis };
  });
}

function score({ samples, shape, role }: CheckStep, limits: FingerLimits[]): number {
  const reader = new FingerReader(limits);
  const right = samples.filter(({ reach, at }) => {
    reader.read(reach, at);
    return (role === 'power' ? powerShape(reader.shape) : reader.shape) === shape;
  });
  return samples.length ? right.length / samples.length : 0;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

const sum = (values: number[]): number => values.reduce((total, v) => total + v, 0);

export const DEFAULT_LIMITS: FingerLimits[] = Array.from({ length: 4 }, () => ({
  up: GESTURE.extendedMargin,
  down: GESTURE.foldedMargin,
}));
