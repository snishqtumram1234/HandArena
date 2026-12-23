import { CHECK } from '../config';
import type { CheckResult, CheckShape, HandCheck, Role } from '../input/handCheck';
import type { Side } from '../input/landmarks';
import { drawGesture } from './gesturePicture';

const NAMES: Record<CheckShape, string> = {
  fist: 'Fist',
  point: 'Index finger',
  two: 'Index + middle',
  three: 'Three fingers',
  open: 'Open palm',
};
const USES: Record<Role, Partial<Record<CheckShape, string>>> = {
  move: { point: 'walk right', two: 'walk left', three: 'jump', fist: 'block', open: 'stand still' },
  power: { point: 'Strike', open: 'Fire', two: 'Lightning', fist: 'Black hole' },
};

interface Actions {
  close(): void;
  again(): void;
  reset(): void;
}

/** The panel that asks for each gesture and then shows how well it was read. */
export class HandCheckScreen {
  private readonly root = document.getElementById('check')!;
  private readonly picture = document.createElement('div');
  private readonly title = document.createElement('h1');
  private readonly note = document.createElement('p');
  private readonly bar = document.createElement('progress');
  private shown = '';

  constructor(private readonly actions: Actions) {
    this.picture.className = 'gesture';
    this.bar.setAttribute('aria-label', 'Hand check progress');
    this.title.setAttribute('aria-live', 'polite');
  }

  hide(): void {
    this.root.hidden = true;
    this.shown = '';
  }

  /** `seen` is true while the hand that is needed is in view. */
  showStep(check: HandCheck, sides: Record<Role, Side>, seen: boolean, otherSeen: boolean): void {
    const { step } = check;
    if (!step) return;
    this.root.hidden = false;
    const side = sides[step.role];
    if (this.shown !== 'steps') {
      this.shown = 'steps';
      this.root.replaceChildren(this.picture, this.title, this.note, this.bar, this.buttons(['Stop (Esc)', this.actions.close]));
    }
    const key = `${side} ${step.shape}`;
    if (this.picture.dataset.key !== key) {
      this.picture.dataset.key = key;
      this.picture.replaceChildren(drawGesture(step.shape, side));
      this.title.textContent = `${side} hand: ${NAMES[step.shape]}`;
    }
    this.picture.classList.toggle('measuring', seen && check.measuring);
    const missing = otherSeen
      ? `I only see your other hand. If this is your ${side.toLowerCase()} hand, press X.`
      : `Show your ${side.toLowerCase()} hand to the camera.`;
    const text = !seen ? missing : check.measuring ? 'Hold it...' : 'Make this shape';
    if (this.note.textContent !== text) this.note.textContent = text;
    this.bar.value = check.progress;
  }

  showResult(result: CheckResult, sides: Record<Role, Side>, saved: boolean, onBattery: boolean): void {
    this.root.hidden = false;
    this.shown = 'result';
    this.picture.dataset.key = '';
    const title = document.createElement('h1');
    title.textContent = 'Your hands';
    const tables = document.createElement('div');
    tables.className = 'scores';
    for (const role of ['move', 'power'] as const) {
      const list = document.createElement('ul');
      list.setAttribute('aria-label', `${sides[role]} hand`);
      const head = document.createElement('li');
      head.className = 'head';
      head.textContent = `${sides[role]} hand`;
      list.append(head);
      for (const { shape, score } of result.scores.filter((s) => s.role === role)) {
        const row = document.createElement('li');
        const name = document.createElement('span');
        name.textContent = `${NAMES[shape]} (${USES[role][shape]})`;
        const points = document.createElement('b');
        const weak = score < CHECK.weakBelow;
        points.textContent = `${Math.floor(score * 10)}/10${weak ? ' weak' : ''}`;
        row.classList.toggle('weak', weak);
        row.append(name, points);
        list.append(row);
      }
      tables.append(list);
    }
    const percent = (n: number) => `${Math.round(n * 100)}%`;
    const summary = document.createElement('p');
    summary.textContent = !result.changed.length
      ? `Read correctly: ${percent(result.after)}. Your current settings already fit best, so nothing changed.`
      : `Read correctly: ${percent(result.before)} before, ${percent(result.after)} now. ` +
        (saved ? 'Saved on this device.' : 'Your browser did not allow saving, so this lasts until you close the page.');
    const speed = document.createElement('p');
    const slow = result.tracksPerSecond < CHECK.slowTracking;
    speed.textContent = `Hand tracking: ${Math.round(result.tracksPerSecond)} times a second${slow ? ' (slow)' : ''}.` +
      (slow && onBattery ? ' Your laptop is on battery. Plug in the charger for faster detection.' : '');
    this.root.replaceChildren(
      title, tables, summary, speed,
      this.buttons(['Done', this.actions.close], ['Try again', this.actions.again], ['Use standard settings', this.actions.reset]),
    );
  }

  private buttons(...list: Array<[string, () => void]>): HTMLElement {
    const row = document.createElement('div');
    row.className = 'levels';
    for (const [text, action] of list) {
      const button = document.createElement('button');
      button.textContent = text;
      button.addEventListener('click', () => {
        // Give the keyboard back to the game.
        button.blur();
        action();
      });
      row.append(button);
    }
    return row;
  }
}
