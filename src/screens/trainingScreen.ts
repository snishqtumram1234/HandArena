import { TRAINING } from '../config';
import type { Match } from '../game/match';
import { LESSONS, coachTip } from '../game/training';
import type { LessonId } from '../game/training';
import type { Shape } from '../input/gestures';
import type { CheckShape, Role } from '../input/handCheck';
import type { Side } from '../input/landmarks';
import { drawGesture } from './gesturePicture';

interface Guide {
  title: string;
  tip: string;
  role: Role;
  shape: CheckShape;
  /** What to do with the hand, after "Left hand:". */
  how: string;
  key: string;
}

const GUIDES: Record<LessonId, Guide> = {
  right: { title: 'Walk right', tip: 'Get closer', role: 'move', shape: 'point', how: 'index finger up', key: 'D' },
  left: { title: 'Walk left', tip: 'Get closer', role: 'move', shape: 'two', how: 'index and middle finger up', key: 'A' },
  jump: { title: 'Jump twice', tip: 'Jump', role: 'move', shape: 'three', how: 'three fingers up', key: 'W' },
  block: { title: 'Block two fireballs', tip: 'Block now!', role: 'move', shape: 'fist', how: 'make a fist and keep it', key: 'S' },
  strike: { title: 'Strike three times', tip: 'Strike!', role: 'power', shape: 'point', how: 'index finger up, and keep it up', key: 'J' },
  fire: { title: 'Hit with Fire twice', tip: 'Fire!', role: 'power', shape: 'open', how: 'open palm', key: 'K' },
  lightning: { title: 'Hit with Lightning twice', tip: 'Lightning!', role: 'power', shape: 'two', how: 'index and middle finger up', key: 'L' },
  blackhole: { title: 'Black hole', tip: 'Black hole!', role: 'power', shape: 'fist', how: 'hold a fist until the ring is full, then open', key: 'I (hold, then let go)' },
};

export type HandsNow = Record<Role, { seen: boolean; shape: Shape | null }>;

/** Shows the current lesson, and tips during the sample match. */
export class TrainingScreen {
  private readonly root = document.getElementById('training')!;
  private readonly picture = document.getElementById('lesson-picture')!;
  private readonly bar = document.getElementById('lesson-progress') as HTMLProgressElement;
  private tip: { id: LessonId; at: number } = { id: 'right', at: -Infinity };

  show(match: Match, sides: Record<Role, Side>, hands: HandsNow, camera: boolean, now: number): void {
    const { phase, training } = match;
    const coaching = match.difficulty === 'sample' && phase === 'fight';
    const { lesson } = training;
    this.root.hidden = !(phase === 'training' && lesson) && !coaching;
    if (this.root.hidden) return;

    const id = coaching ? this.currentTip(match, now) : lesson!.id;
    const guide = GUIDES[id];
    const side = sides[guide.role];
    const hand = hands[guide.role];
    const done = !coaching && training.successMs !== null;
    const charged = id === 'blackhole' && match.game.player.charge >= 1;
    const shape = charged ? 'open' : guide.shape;

    this.root.classList.toggle('tip', coaching);
    this.root.classList.toggle('done', done);
    document.getElementById('skip')!.hidden = coaching;
    this.bar.hidden = coaching;
    const key = `${side} ${shape}`;
    if (this.picture.dataset.key !== key) {
      this.picture.dataset.key = key;
      this.picture.replaceChildren(drawGesture(shape, side));
    }
    // The hand in the picture turns green when the camera reads the right shape.
    this.picture.classList.toggle('measuring', done || (hand.seen && hand.shape === shape));

    this.write('lesson-step', coaching ? 'Tip' : `Step ${training.index + 1} of ${LESSONS.length}`);
    this.write('lesson-title', done ? 'Well done!' : coaching ? guide.tip : guide.title);
    const how = charged ? 'open it now!' : guide.how;
    this.write('lesson-how', camera && !hand.seen
      ? `Show your ${side.toLowerCase()} hand to the camera.`
      : camera ? `${side} hand: ${how}.` : `Key: ${guide.key}. With the camera, ${side.toLowerCase()} hand: ${how}.`);
    if (!coaching) this.bar.value = done ? 1 : training.count / lesson!.goal;
  }

  /** Changes slowly enough to read, except for a warning. */
  private currentTip(match: Match, now: number): LessonId {
    const id = coachTip(match.game);
    if (id !== this.tip.id && (id === 'block' || now - this.tip.at > TRAINING.tipMs)) this.tip = { id, at: now };
    return this.tip.id;
  }

  private write(id: string, text: string): void {
    const target = document.getElementById(id)!;
    if (target.textContent !== text) target.textContent = text;
  }
}
