import { FIGHTER } from '../config';
import type { Fighter } from '../game/fighter';

/**
 * Where the body's key points should be, relative to the ground under the
 * fighter. x points where the fighter looks and y points up. Elbows and knees
 * are worked out from these when drawing.
 */
export interface Pose {
  hipX: number;
  hipY: number;
  /** Forward tilt of the torso, in radians. */
  lean: number;
  /** Extra tilt of the head. */
  nod: number;
  frontHandX: number;
  frontHandY: number;
  backHandX: number;
  backHandY: number;
  frontFootX: number;
  frontFootY: number;
  backFootX: number;
  backFootY: number;
  /** How far the toes point down, 0 flat. */
  toes: number;
}

const STANCE: Pose = {
  hipX: -3, hipY: 88, lean: 0.14, nod: 0.05,
  frontHandX: 46, frontHandY: 139, backHandX: 25, backHandY: 127,
  frontFootX: 27, frontFootY: 0, backFootX: -29, backFootY: 0, toes: 0,
};
const { x: HAND_X, y: HAND_Y } = FIGHTER.hand;
/** Half the length of a step. */
const STEP = 36;

/** The pose to move toward right now. `walked` is the signed distance walked forward. */
export function targetPose(f: Fighter, time: number, walked: number): Pose {
  const pose = { ...STANCE };
  if (f.state === 'down') return fallenPose(pose, f.grounded);
  if (f.held) return heldPose(pose, time);
  if (f.stunMs > 0) return hitPose(pose, f.grounded);
  if (f.state === 'won' && f.grounded) return winPose(pose, time);
  const forward = (f.vx * f.facing) / FIGHTER.walkSpeed;

  if (!f.grounded) jumpPose(pose, f.vy);
  else if (Math.abs(forward) > 0.12 && !f.act) walkPose(pose, forward, walked);
  else {
    const breath = Math.sin(time * 2.6);
    pose.hipY += breath * 1.6;
    pose.frontHandY += breath * 2.6;
    pose.backHandY += Math.sin(time * 2.6 - 0.5) * 2.6;
  }

  if (f.act) actPose(pose, f);
  else if (f.blocking) blockPose(pose);
  else if (f.charge > 0) chargePose(pose, f.charge, time);
  else if (f.grounded && f.landedMs < FIGHTER.landMs) {
    pose.hipY -= 24;
    pose.lean += 0.22;
    pose.frontHandY -= 24;
    pose.backHandY -= 22;
  }
  return pose;
}

/** Feet stay planted during the first half of each step, so they do not slide. */
function walkPose(pose: Pose, forward: number, walked: number): void {
  const foot = (phase: number): [number, number] => {
    const p = phase - Math.floor(phase);
    return p < 0.5 ? [STEP - 4 * STEP * p, 0] : [-STEP + 4 * STEP * (p - 0.5), Math.sin((p - 0.5) * 2 * Math.PI) * 18];
  };
  const phase = walked / (4 * STEP);
  [pose.frontFootX, pose.frontFootY] = foot(phase);
  [pose.backFootX, pose.backFootY] = foot(phase + 0.5);
  const swing = Math.cos(phase * 2 * Math.PI);
  pose.hipX = 0;
  pose.hipY = 88 + Math.cos(phase * 4 * Math.PI + Math.PI) * 2.5;
  pose.lean = 0.14 + 0.12 * forward;
  pose.frontHandX = 40 - swing * 9;
  pose.backHandX = 24 + swing * 12;
}

function jumpPose(pose: Pose, vy: number): void {
  // 1 while rising, -1 while falling.
  const rise = Math.max(-1, Math.min(1, -vy / (FIGHTER.jumpSpeed * 0.6)));
  const tuck = 1 - Math.abs(rise);
  pose.hipY = 92;
  pose.lean = 0.16 + tuck * 0.2;
  pose.frontFootX = 24;
  pose.frontFootY = 14 + tuck * 34 + Math.max(0, rise) * 12;
  pose.backFootX = -22 - Math.max(0, rise) * 14;
  pose.backFootY = 4 + tuck * 30;
  pose.frontHandX = 42;
  pose.frontHandY = 150 + rise * 26;
  pose.backHandX = -24;
  pose.backHandY = 142 - rise * 18;
  pose.toes = 0.7;
}

function blockPose(pose: Pose): void {
  pose.hipX = -10;
  pose.hipY = 80;
  pose.lean = 0.02;
  pose.nod = 0.22;
  pose.frontHandX = 32;
  pose.frontHandY = 166;
  pose.backHandX = 34;
  pose.backHandY = 142;
  pose.frontFootX = 26;
  pose.backFootX = -38;
}

/** Both hands cup the growing orb. */
function chargePose(pose: Pose, charge: number, time: number): void {
  const tremble = Math.sin(time * 48) * charge * 1.4;
  const gap = 14 + 14 * charge;
  pose.hipY -= 5 + 6 * charge;
  pose.lean += 0.06;
  pose.frontHandX = HAND_X - 8 + tremble;
  pose.frontHandY = HAND_Y - gap;
  pose.backHandX = HAND_X - 12 - tremble;
  pose.backHandY = HAND_Y + gap;
}

function actPose(pose: Pose, f: Fighter): void {
  const { kind, ageMs } = f.act!;
  if (kind === 'strike') return strikePose(pose, ageMs, f.strikes % 2 === 0, f.grounded);
  // Settle back to the stance at the end.
  if (ageMs > FIGHTER.busyMs[kind] - 90) return;

  pose.frontHandX = HAND_X;
  pose.frontHandY = HAND_Y;
  if (kind === 'fire') {
    pose.lean = 0.34;
    pose.hipX = 8;
    pose.backHandX = HAND_X - 10;
    pose.backHandY = HAND_Y - 13;
  } else if (kind === 'lightning') {
    // Point with the front hand and call the sky with the other.
    pose.lean = 0.05;
    pose.nod = 0.1;
    pose.backHandX = -26;
    pose.backHandY = 204;
  } else {
    pose.lean = 0.42;
    pose.hipX = 12;
    pose.backHandX = HAND_X - 4;
    pose.backHandY = HAND_Y + 14;
  }
  if (!f.grounded) return;
  pose.hipY = kind === 'lightning' ? 88 : 80;
  pose.frontFootX = 40;
  pose.backFootX = -40;
}

function strikePose(pose: Pose, ageMs: number, kick: boolean, grounded: boolean): void {
  const windup = ageMs < FIGHTER.strike.hitMs * 0.45;
  if (ageMs > FIGHTER.busyMs.strike - 100) return;
  if (kick) {
    pose.lean = windup ? 0.1 : -0.42;
    pose.hipX = windup ? 0 : 10;
    pose.hipY = 92;
    pose.backFootX = windup ? 12 : 101;
    pose.backFootY = windup ? 42 : 122;
    pose.toes = 0;
    if (grounded) pose.frontFootX = 4;
    pose.frontHandX = 28;
    pose.backHandX = windup ? 20 : -20;
    pose.backHandY = 122;
    return;
  }
  pose.lean = windup ? 0 : 0.42;
  pose.hipX = windup ? -8 : 13;
  pose.backHandX = windup ? -14 : 101;
  pose.backHandY = windup ? 128 : HAND_Y - 2;
  pose.frontHandX = windup ? 44 : 20;
  pose.frontHandY = windup ? 140 : 132;
  if (grounded) {
    pose.hipY = 82;
    pose.frontFootX = 40;
    pose.backFootX = -40;
  }
}

function hitPose(pose: Pose, grounded: boolean): Pose {
  Object.assign(pose, {
    hipX: -12, hipY: 82, lean: -0.42, nod: -0.4,
    frontHandX: 34, frontHandY: 118, backHandX: -44, backHandY: 136,
    frontFootX: 26, backFootX: -36,
  });
  if (!grounded) Object.assign(pose, { frontFootY: 26, backFootY: 12, toes: 0.6 });
  return pose;
}

/** Limbs stretched and shaking inside a black hole. */
function heldPose(pose: Pose, time: number): Pose {
  const shake = (offset: number) => Math.sin(time * 31 + offset) * 5;
  return Object.assign(pose, {
    hipX: shake(0) * 0.4, hipY: 88, lean: -0.3 + shake(1) * 0.012, nod: -0.5,
    frontHandX: 58 + shake(2), frontHandY: 176 + shake(3), backHandX: -66 + shake(4), backHandY: 168 + shake(5),
    frontFootX: 34 + shake(6), frontFootY: 6, backFootX: -40 + shake(7), backFootY: 14, toes: 0.8,
  });
}

/** Knocked onto the back, with the head away from the attacker. */
function fallenPose(pose: Pose, grounded: boolean): Pose {
  return Object.assign(pose, grounded
    ? { hipX: 0, hipY: 13, lean: -1.52, nod: -0.75, frontHandX: -34, frontHandY: 7, backHandX: -92, backHandY: 7, frontFootX: 84, frontFootY: 0, backFootX: 70, backFootY: 2, toes: 0 }
    : { hipX: 0, hipY: 62, lean: -1.15, nod: -0.4, frontHandX: 20, frontHandY: 112, backHandX: -30, backHandY: 124, frontFootX: 74, frontFootY: 58, backFootX: 62, backFootY: 34, toes: 0.4 });
}

function winPose(pose: Pose, time: number): Pose {
  const breath = Math.sin(time * 3) * 2;
  return Object.assign(pose, {
    hipX: 0, hipY: 92 + breath * 0.5, lean: -0.05, nod: -0.12,
    frontHandX: 16, frontHandY: 222 + breath, backHandX: -30, backHandY: 104,
    frontFootX: 18, backFootX: -20,
  });
}

/** How quickly the body follows its target pose. Fast moves need a fast blend. */
export function blendRate(f: Fighter): number {
  if (f.state === 'down') return 13;
  if (f.stunMs > 0 || f.held) return 34;
  if (f.state === 'won') return 9;
  if (f.act) return f.act.kind === 'strike' ? 48 : 30;
  if (!f.grounded) return 18;
  return Math.abs(f.vx) > 40 || f.blocking ? 28 : 15;
}

/** Moves every value of `pose` part of the way to `target`, so poses never snap. */
export function blendPose(pose: Pose, target: Pose, rate: number, dt: number): void {
  const k = 1 - Math.exp(-rate * dt);
  for (const key of Object.keys(pose) as Array<keyof Pose>) pose[key] += (target[key] - pose[key]) * k;
}

export const stance = (): Pose => ({ ...STANCE });
