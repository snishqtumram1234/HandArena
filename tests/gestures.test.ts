import { describe, expect, it } from 'vitest';
import { GESTURE, MOVE } from '../src/config';
import { MoveHand, PowerHand, classifyShape } from '../src/input/gestures';
import type { Shape } from '../src/input/gestures';
import { type PowerAction } from '../src/game/intent';
import { FIST, OPEN, POINT, TWO, hand } from './hands';

const STEP = 20;

describe('classifyShape', () => {
  it('names each shape at any distance and tilt', () => {
    for (const size of [0.05, 0.15, 0.4]) {
      for (const angle of [-0.8, 0, 0.8]) {
        const shape = (up: boolean[]) => classifyShape(hand(up, 0.5, 0.6, size, angle));
        expect(shape(OPEN)).toBe('open');
        expect(shape(FIST)).toBe('fist');
        expect(shape(POINT)).toBe('point');
        expect(shape(TWO)).toBe('two');
        expect(shape([true, true, true, false])).toBe('other');
      }
    }
  });
});

/** Plays [shape, duration] steps and returns every action fired. */
function play(...steps: Array<[Shape | null, number]>): PowerAction[] {
  const power = new PowerHand();
  const fired: PowerAction[] = [];
  let now = 1000;
  for (const [shape, duration] of steps) {
    for (const end = now + duration; now < end; now += STEP) {
      const action = power.update(shape, now);
      if (action) fired.push(action);
    }
  }
  return fired;
}

describe('PowerHand', () => {
  it('fires once per gesture, however long it is held', () => {
    expect(play(['point', 1000], ['two', 1000], ['open', 1000])).toEqual(['strike', 'lightning', 'fire']);
  });

  it('ignores shapes shorter than the stable time', () => {
    expect(play(['point', 1000], ['open', GESTURE.stableMs - STEP], ['point', 500])).toEqual(['strike']);
  });

  it('fires again after the hand relaxes', () => {
    expect(play(['open', 300], ['other', 200], ['open', 300])).toEqual(['fire', 'fire']);
  });

  it('releases a black hole from a charged fist without also casting fire', () => {
    expect(play(['fist', 1000], ['open', 2000])).toEqual(['blackhole']);
  });

  it('releases through a half-open hand', () => {
    expect(play(['fist', 1000], ['other', 150], ['open', 2000])).toEqual(['blackhole']);
  });

  it('cancels an uncharged fist without casting fire', () => {
    expect(play(['fist', 400], ['open', 2000])).toEqual([]);
    expect(play(['fist', GESTURE.chargeMs - STEP], ['open', 2000])).toEqual([]);
  });

  it('ignores open palm only during the window after release', () => {
    expect(play(['fist', 1000], ['open', 100], ['other', 100], ['open', 300])).toEqual(['blackhole']);
    expect(play(['fist', 1000], ['open', 500], ['other', 200], ['open', 300])).toEqual(['blackhole', 'fire']);
  });

  it('drops the charge when the hand is lost', () => {
    expect(play(['fist', 1000], [null, 40], ['open', 300])).not.toContain('blackhole');
  });
});

describe('MoveHand', () => {
  const PALM = 0.15;

  function ready(): { move: MoveHand; now: number } {
    const move = new MoveHand();
    let now = 0;
    for (; now <= MOVE.restMs + STEP; now += STEP) move.update(hand(OPEN), now);
    return { move, now };
  }

  it('walks past the dead zone and stops near neutral', () => {
    const { move, now } = ready();
    const at = (palms: number, from: number) => {
      let state = move.update(hand(OPEN, 0.5 + palms * PALM), from);
      for (let t = from; t < from + 500; t += STEP) state = move.update(hand(OPEN, 0.5 + palms * PALM), t);
      return state.walk;
    };
    expect(at(0.3, now)).toBe(0);
    expect(at(1.2, now + 500)).toBe(1);
    expect(at(0.1, now + 1000)).toBe(0);
    expect(at(-1.2, now + 1500)).toBe(-1);
  });

  it('keeps neutral away from both frame edges', () => {
    const neutralAt = (x: number) => {
      const move = new MoveHand();
      move.update(hand(OPEN, x), 0);
      move.setNeutral();
      return move.neutral!.x;
    };
    const room = MOVE.edgeRoom * PALM;
    expect(neutralAt(0.1)).toBeCloseTo(room);
    expect(neutralAt(1.3)).toBeCloseTo(4 / 3 - room);
    expect(neutralAt(0.6)).toBeCloseTo(0.6, 1);
  });

  it('sets neutral where the hand comes to rest, not where it first appears', () => {
    const move = new MoveHand();
    let now = 0;
    // The hand enters from the right for well over a second, then rests on the left.
    for (; now <= 1500; now += STEP) move.update(hand(OPEN, 1 - (now / 1500) * 0.6), now);
    expect(move.neutral).toBeNull();
    for (; now <= 2500; now += STEP) move.update(hand(OPEN, 0.4), now);
    expect(move.neutral!.x).toBeCloseTo(0.4, 1);
    expect(move.update(hand(OPEN, 0.4), now).walk).toBe(0);
  });

  it('keeps neutral through a short loss and sets a new one after a long loss', () => {
    const { move, now } = ready();
    const first = move.neutral!.x;
    move.update(null, now);
    move.update(hand(OPEN, 0.8), now + 500);
    expect(move.neutral!.x).toBe(first);
    move.update(null, now + 520);
    const back = now + 520 + MOVE.forgetNeutralMs;
    for (let t = back; t < back + 1000; t += STEP) move.update(hand(OPEN, 0.8), t);
    expect(move.neutral!.x).toBeCloseTo(0.8, 1);
  });

  it('blocks with a fist', () => {
    const { move, now } = ready();
    move.update(hand(FIST), now);
    expect(move.update(hand(FIST), now + 100).block).toBe(true);
  });

  it('jumps once on a quick raise and not on a slow one', () => {
    const raise = (duration: number) => {
      const { move, now } = ready();
      let jumps = 0;
      for (let t = 0; t <= duration; t += STEP) {
        if (move.update(hand(OPEN, 0.5, 0.6 - (t / duration) * 1.5 * PALM), now + t).jump) jumps++;
      }
      return jumps;
    };
    expect(raise(200)).toBe(1);
    expect(raise(1500)).toBe(0);
  });

  it('stands still when the hand is lost', () => {
    const { move, now } = ready();
    expect(move.update(null, now)).toEqual({ walk: 0, block: false, jump: false });
  });
});
