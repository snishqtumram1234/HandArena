import { IDENTITY } from '../config';
import { distance, palmCenter, palmSize } from './landmarks';
import type { Point, Side } from './landmarks';

export interface Detection {
  label: Side;
  points: Point[];
}

interface Slot {
  points: Point[];
  center: Point;
  seenAt: number;
  /** When the label started to disagree with this slot. */
  mismatchSince: number | null;
}

const SIDES: readonly Side[] = ['Left', 'Right'];

/** Keeps left and right stable by last known position when labels flicker or hands cross. */
export class HandIdentity {
  private slots: Record<Side, Slot | null> = { Left: null, Right: null };

  update(detections: Detection[], now: number): void {
    for (const side of SIDES) {
      const slot = this.slots[side];
      if (slot && now - slot.seenAt > IDENTITY.rememberMs) this.slots[side] = null;
    }
    // A lasting disagreement means the hands may be swapped, so decide both again.
    if (SIDES.some((side) => this.mislabelled(side, now))) this.slots = { Left: null, Right: null };

    const hands = removeDuplicates(detections).slice(0, 2);
    if (hands.length === 1) {
      const side = this.cost(hands[0], 'Left') <= this.cost(hands[0], 'Right') ? 'Left' : 'Right';
      this.assign(side, hands[0], now);
    } else if (hands.length === 2) {
      const [a, b] = hands;
      const fresh = !this.slots.Left && !this.slots.Right;
      const pair = (left: Detection, right: Detection) => {
        const crossed = palmCenter(left.points).x > palmCenter(right.points).x;
        return this.cost(left, 'Left') + this.cost(right, 'Right') + (fresh && crossed ? IDENTITY.crossedCost : 0);
      };
      const straight = pair(a, b);
      const crossed = pair(b, a);
      this.assign('Left', straight <= crossed ? a : b, now);
      this.assign('Right', straight <= crossed ? b : a, now);
    }
  }

  /** The hand's points, held briefly after it is lost, then null. */
  get(side: Side, now: number): Point[] | null {
    const slot = this.slots[side];
    return slot && now - slot.seenAt < IDENTITY.holdLostMs ? slot.points : null;
  }

  private mislabelled(side: Side, now: number): boolean {
    const since = this.slots[side]?.mismatchSince ?? null;
    return since !== null && now - since >= IDENTITY.relabelMs;
  }

  private cost(hand: Detection, side: Side): number {
    const slot = this.slots[side];
    const matches = hand.label === side;
    if (!slot) return matches ? IDENTITY.newHandCost : IDENTITY.newHandMismatchCost;
    return distance(palmCenter(hand.points), slot.center) + (matches ? 0 : IDENTITY.labelMismatchCost);
  }

  private assign(side: Side, hand: Detection, now: number): void {
    const mismatchSince = hand.label === side ? null : (this.slots[side]?.mismatchSince ?? now);
    this.slots[side] = { points: hand.points, center: palmCenter(hand.points), seenAt: now, mismatchSince };
  }
}

function removeDuplicates(detections: Detection[]): Detection[] {
  const kept: Detection[] = [];
  for (const d of detections) {
    const limit = palmSize(d.points) * IDENTITY.duplicatePalms;
    if (!kept.some((k) => distance(palmCenter(k.points), palmCenter(d.points)) < limit)) kept.push(d);
  }
  return kept;
}
