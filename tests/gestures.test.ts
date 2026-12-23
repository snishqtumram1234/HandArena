import { describe, expect, it } from 'vitest';
import { GESTURE, MOVE } from '../src/config';
import { FingerReader, MoveHand, PowerHand, powerShape } from '../src/input/gestures';
import { DEFAULT_LIMITS } from '../src/input/handCheck';
import type { Shape } from '../src/input/gestures';
import { type PowerAction } from '../src/game/intent';
import { FIST, OPEN, POINT, THREE, TWO, hand } from './hands';

const STEP = 20;

describe('FingerReader', () => {
  it('names each shape at any distance and tilt', () => {
    for (const size of [0.05, 0.15, 0.4]) {
      for (const angle of [-0.8, 0, 0.8]) {
        const shape = (up: boolean[]) => {
          const fingers = new FingerReader(DEFAULT_LIMITS);
          fingers.update(hand(up, 0.5, 0.6, size, angle), 0);
          return fingers.shape;
        };
        expect(shape(OPEN)).toBe('open');
        expect(shape(FIST)).toBe('fist');
        expect(shape(POINT)).toBe('point');
        expect(shape(TWO)).toBe('two');
        expect(shape(THREE)).toBe('three');
        expect(shape([false, true, true, false])).toBe('other');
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

describe('lazy ring and pinky', () => {
  const read = (reach: number[]) => {
    const fingers = new FingerReader(DEFAULT_LIMITS);
    fingers.read(reach, 0);
    return fingers.shape;
  };

  it('ignores ring and pinky fingers that lift a little', () => {
    for (const ring of [-0.3, 0.1, 0.28]) {
      for (const pinky of [-0.3, 0.1, 0.24]) {
        expect(read([0.5, -0.3, ring, pinky])).toBe('point');
        expect(read([0.5, 0.55, ring, pinky])).toBe('two');
      }
    }
    expect(read([0.5, 0.55, 0.5, 0.24])).toBe('three');
  });

  it('still sees an open palm with a short pinky', () => {
    expect(read([0.5, 0.55, 0.5, 0.33])).toBe('open');
    expect(powerShape(read([0.5, 0.55, 0.5, 0.1]))).toBe('open');
  });
});

describe('PowerHand', () => {
  it('fires once for a short gesture', () => {
    expect(play(['point', 300], ['two', 300], ['open', 300])).toEqual(['strike', 'lightning', 'fire']);
  });

  it('keeps striking until another gesture is shown', () => {
    expect(play(['point', GESTURE.strikeRepeatMs * 3 + 100])).toEqual(Array(4).fill('strike'));
    // An unclear hand in between is not another gesture.
    expect(play(['point', 300], ['other', 200], ['point', 300])).toEqual(['strike', 'strike']);
    expect(play(['point', 300], ['fist', 1000])).toEqual(['strike']);
  });

  it('does not cast again when the hand is lost for a moment', () => {
    expect(play(['open', 300], [null, 60], ['open', 500])).toEqual(['fire']);
    expect(play(['open', 300], [null, 60], ['two', 500])).toEqual(['fire', 'lightning']);
  });

  it('casts again when the player takes the hand away and shows the gesture again', () => {
    expect(play(['two', 300], [null, 300], ['two', 500])).toEqual(['lightning', 'lightning']);
  });

  it('waits for moving fingers before one or two fingers count', () => {
    const passing = new PowerHand();
    expect([0, 33, 66, 99].map((t) => passing.update('two', t, true))).toEqual([null, null, null, null]);
    expect(passing.update('two', 132, false)).toBe('lightning');
  });

  it('answers within two camera frames', () => {
    const power = new PowerHand();
    expect([0, 33].map((t) => power.update('open', t))).toEqual([null, 'fire']);
  });

  it('casts fire when a quick fist opens', () => {
    expect(play(['open', 200], ['fist', 180], ['open', 200], ['fist', 180], ['open', 200])).toEqual(['fire', 'fire', 'fire']);
  });

  it('ignores shapes shorter than the stable time', () => {
    expect(play(['open', 300], ['point', GESTURE.stableMs.point - 5], ['open', 200])).toEqual(['fire']);
  });

  it('fires again after a fist', () => {
    expect(play(['open', 300], ['fist', 200], ['open', 300])).toEqual(['fire', 'fire']);
  });

  it('releases a black hole from a charged fist without also casting fire', () => {
    expect(play(['fist', 1000], ['open', 2000])).toEqual(['blackhole']);
  });

  it('releases through a half-open hand', () => {
    expect(play(['fist', 1000], ['other', 150], ['open', 2000])).toEqual(['blackhole']);
  });

  it('casts fire from an uncharged fist, so opening the hand always does something', () => {
    expect(play(['fist', 400], ['open', 2000])).toEqual(['fire']);
    expect(play(['fist', GESTURE.chargeMs - STEP], ['open', 2000])).toEqual(['fire']);
  });

  it('ignores open palm only during the window after release', () => {
    expect(play(['fist', 1000], ['open', 100], ['fist', 100], ['open', 300])).toEqual(['blackhole']);
    expect(play(['fist', 1000], ['open', 500], ['fist', 200], ['open', 300])).toEqual(['blackhole', 'fire']);
  });

  it('drops the charge when the hand is lost', () => {
    expect(play(['fist', 1000], [null, 40], ['open', 300])).not.toContain('blackhole');
  });
});

describe('MoveHand', () => {
  /** Plays [fingers, duration] steps and returns the state after each, plus the number of jumps. */
  function move(...steps: Array<[boolean[] | null, number]>) {
    const mover = new MoveHand(DEFAULT_LIMITS);
    let now = 1000;
    let jumps = 0;
    const states = steps.map(([up, duration]) => {
      let state = { walk: 0, block: false, jump: false } as ReturnType<MoveHand['update']>;
      for (const end = now + duration; now < end; now += STEP) {
        // The hand wanders on purpose: its position must not matter.
        state = mover.update(up && hand(up, 0.5 + Math.sin(now / 90) * 0.2, 0.6 + Math.cos(now / 70) * 0.1), now);
        if (state.jump) jumps++;
      }
      return { walk: state.walk, block: state.block };
    });
    return { states, jumps };
  }
  const still = { walk: 0, block: false };

  it('walks right, walks left, blocks and stands still, wherever the hand is', () => {
    expect(move([POINT, 300], [TWO, 300], [FIST, 300], [OPEN, 300], [null, 100])).toEqual({
      states: [{ walk: 1, block: false }, { walk: -1, block: false }, { walk: 0, block: true }, still, still],
      jumps: 0,
    });
  });

  it('keeps jumping while three fingers are up', () => {
    expect(move([OPEN, 300], [THREE, 400])).toEqual({ states: [still, still], jumps: 1 });
    expect(move([OPEN, 300], [THREE, MOVE.jumpRepeatMs * 2 + 200]).jumps).toBe(3);
    expect(move([THREE, 300], [FIST, 200], [THREE, 300]).jumps).toBe(2);
  });

  it('keeps the walking direction while jumping', () => {
    expect(move([POINT, 300], [THREE, 400]).states[1].walk).toBe(1);
    expect(move([TWO, 300], [THREE, 400]).states[1].walk).toBe(-1);
    expect(move([POINT, 300], [THREE, 2000]).states[1].walk).toBe(1);
    expect(move([POINT, 300], [THREE, 400], [OPEN, 200]).states[2].walk).toBe(0);
    expect(move([POINT, 300], [FIST, 500], [THREE, 400]).states[2].walk).toBe(0);
  });

  it('does not jump again when the hand is lost and comes back', () => {
    expect(move([THREE, 300], [null, 60], [THREE, 300]).jumps).toBe(1);
  });

  it('goes on with the last move while the hand is unclear', () => {
    const unclear = [false, true, false, false];
    expect(move([TWO, 300], [unclear, 500]).states[1]).toEqual({ walk: -1, block: false });
    expect(move([FIST, 300], [unclear, 500]).states[1]).toEqual({ walk: 0, block: true });
  });

  it('keeps walking through one misread frame', () => {
    expect(move([POINT, 300], [FIST, STEP], [POINT, STEP]).states).toEqual(Array(3).fill({ walk: 1, block: false }));
  });
});
