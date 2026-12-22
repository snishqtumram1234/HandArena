import { UI } from './config';
import { startCamera } from './input/camera';
import { MoveHand, PowerHand, classifyShape, extendedFingers } from './input/gestures';
import type { MoveState, PowerAction, Shape } from './input/gestures';
import { HandIdentity } from './input/handIdentity';
import { HandTracker } from './input/handTracker';
import type { Point, Side } from './input/landmarks';
import { drawPreview } from './render/preview';
import type { HandView } from './render/preview';

const ACTION_NAMES: Record<PowerAction, string> = {
  strike: 'Strike',
  fire: 'Fire',
  lightning: 'Lightning',
  blackhole: 'Black hole',
};
const SHAPE_NAMES: Record<Shape, string> = {
  fist: 'Fist',
  point: 'Index finger',
  two: 'Two fingers',
  open: 'Open palm',
  other: 'Unclear shape',
};
const ACTION_GLOW: Record<PowerAction, string> = {
  strike: '#ffffff',
  fire: '#ff7a1a',
  lightning: '#3aa8ff',
  blackhole: '#9a4dff',
};

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

const video = element<HTMLVideoElement>('video');
const canvas = element<HTMLCanvasElement>('preview');
const ctx = canvas.getContext('2d')!;
const startButton = element<HTMLButtonElement>('start');
const message = element('message');

const identity = new HandIdentity();
let moveHand = new MoveHand();
let powerHand = new PowerHand();
let moveSide: Side = 'Left';
let moveState: MoveState = { walk: 0, block: false, jump: false };
let movePoints: Point[] | null = null;
let powerPoints: Point[] | null = null;
let lastJumpAt = -Infinity;
let lastAction: { action: PowerAction; at: number } | null = null;
let handsSeenAt = 0;

const stats = { frames: 0, tracks: 0, trackMs: 0, since: 0 };

const powerSide = (): Side => (moveSide === 'Left' ? 'Right' : 'Left');

function log(text: string): void {
  const item = document.createElement('li');
  item.textContent = `${new Date().toLocaleTimeString()}  ${text}`;
  const list = element('log');
  list.prepend(item);
  while (list.children.length > UI.logSize) list.lastElementChild?.remove();
}

function setText(id: string, text: string): void {
  const target = element(id);
  if (target.textContent !== text) target.textContent = text;
}

function showSides(): void {
  setText('move-side', `(${moveSide.toLowerCase()})`);
  setText('power-side', `(${powerSide().toLowerCase()})`);
}

function swapHands(): void {
  moveSide = powerSide();
  moveHand = new MoveHand();
  powerHand = new PowerHand();
  lastAction = null;
  showSides();
}

function setNeutral(): void {
  log(moveHand.setNeutral() ? 'Neutral set' : 'Show the move hand first');
}

/** Runs once per new camera frame. */
function readHands(now: number): void {
  movePoints = identity.get(moveSide, now);
  powerPoints = identity.get(powerSide(), now);
  if (movePoints || powerPoints) handsSeenAt = now;

  moveState = moveHand.update(movePoints, now);
  if (moveState.jump) {
    lastJumpAt = now;
    log('Jump');
  }
  const action = powerHand.update(powerPoints && classifyShape(powerPoints), now);
  if (action) {
    lastAction = { action, at: now };
    log(ACTION_NAMES[action]);
  }
}

function moveName(now: number): string {
  if (!movePoints) return 'Not visible';
  if (now - lastJumpAt < UI.actionFlashMs) return 'Jump';
  if (moveState.block) return 'Block';
  if (moveState.walk !== 0) return moveState.walk < 0 ? 'Walk left' : 'Walk right';
  return 'Stand still';
}

function powerName(recent: PowerAction | null): string {
  if (!powerPoints) return 'Not visible';
  if (recent) return ACTION_NAMES[recent];
  if (powerHand.charge >= 1) return 'Charged! Open hand';
  if (powerHand.charge > 0) return 'Charging...';
  return powerHand.shape.current ? SHAPE_NAMES[powerHand.shape.current] : '-';
}

function fingerText(points: Point[] | null): string {
  if (!points) return '';
  const names = ['Index', 'Middle', 'Ring', 'Pinky'];
  const up = extendedFingers(points).flatMap((extended, i) => (extended ? [names[i]] : []));
  return `Fingers up: ${up.join(', ') || 'none'}`;
}

function render(now: number): void {
  const recent = lastAction && now - lastAction.at < UI.actionFlashMs ? lastAction.action : null;
  const move = moveName(now);
  const power = powerName(recent);

  const hands: HandView[] = [];
  if (movePoints) hands.push({ points: movePoints, color: '#7fe3b4', glow: null, charge: 0, label: move });
  if (powerPoints) {
    const glow = recent ? ACTION_GLOW[recent] : powerHand.charge > 0 ? ACTION_GLOW.blackhole : null;
    hands.push({ points: powerPoints, color: '#ffc46b', glow, charge: powerHand.charge, label: power });
  }
  const { neutral, palm } = moveHand;
  drawPreview(ctx, video, hands, neutral && { point: neutral, palm });

  setText('move-name', move);
  setText('power-name', power);
  setText('move-fingers', fingerText(movePoints));
  setText('power-fingers', fingerText(powerPoints));
  element('hint').hidden = now - handsSeenAt < UI.showHandsMs;
}

function updateStats(now: number, delegate: string): void {
  stats.frames++;
  const elapsed = now - stats.since;
  if (elapsed < 1000) return;
  const perSecond = (n: number) => Math.round((n * 1000) / elapsed);
  const cost = stats.tracks ? (stats.trackMs / stats.tracks).toFixed(0) : '-';
  setText('stats', `${perSecond(stats.frames)} fps, tracking ${perSecond(stats.tracks)}/s, ${cost} ms each (${delegate})`);
  Object.assign(stats, { frames: 0, tracks: 0, trackMs: 0, since: now });
}

function run(tracker: HandTracker): void {
  handsSeenAt = stats.since = performance.now();
  const frame = () => {
    const now = performance.now();
    const detections = tracker.detect(video, now);
    if (detections) {
      stats.tracks++;
      stats.trackMs += performance.now() - now;
      identity.update(detections, now);
      readHands(now);
    }
    render(now);
    updateStats(now, tracker.delegate);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

async function start(): Promise<void> {
  startButton.hidden = true;
  try {
    message.textContent = 'Waiting for the camera. Choose Allow if the browser asks.';
    await startCamera(video);
    message.textContent = 'Loading hand tracking...';
    const tracker = await HandTracker.create(video);
    element('overlay').hidden = true;
    run(tracker);
  } catch (error) {
    console.error(error);
    const stream = video.srcObject;
    if (stream instanceof MediaStream) stream.getTracks().forEach((track) => track.stop());
    message.textContent = error instanceof Error ? error.message : 'Hand tracking could not start.';
    startButton.textContent = 'Try again';
    startButton.hidden = false;
  }
}

showSides();
startButton.addEventListener('click', () => void start());
element('neutral').addEventListener('click', setNeutral);
element('swap').addEventListener('click', swapHands);
window.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.code === 'KeyN') setNeutral();
  if (event.code === 'KeyX') swapHands();
});
