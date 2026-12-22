import { ARENA, EFFECTS, GAME, UI } from './config';
import type { PowerAction } from './game/intent';
import { mergeIntents } from './game/intent';
import { Game } from './game/game';
import { startCamera } from './input/camera';
import { MoveHand, PowerHand, classifyShape, extendedFingers } from './input/gestures';
import type { MoveState, Shape } from './input/gestures';
import { HandIdentity } from './input/handIdentity';
import { HandTracker } from './input/handTracker';
import { KeyboardInput } from './input/keyboard';
import type { Point, Side } from './input/landmarks';
import { Arena } from './render/arena';
import { FighterView } from './render/fighterView';
import { HandAura } from './render/handAura';
import type { AuraElement } from './render/handAura';
import { PowerEffects } from './render/powerEffects';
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

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

const video = element<HTMLVideoElement>('video');
const arenaCtx = element<HTMLCanvasElement>('arena').getContext('2d', { alpha: false })!;
const previewCtx = element<HTMLCanvasElement>('preview').getContext('2d')!;
const startButton = element<HTMLButtonElement>('start');
const message = element('message');

const game = new Game();
const keyboard = new KeyboardInput();
const arena = new Arena();
const effects = new PowerEffects(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const fighterView = new FighterView(game.player);
const aura = new HandAura();

let tracker: HandTracker | null = null;
let identity = new HandIdentity();
let moveHand = new MoveHand();
let powerHand = new PowerHand();
let moveSide: Side = 'Left';
let moveState: MoveState = { walk: 0, block: false, jump: false };
let movePoints: Point[] | null = null;
let powerPoints: Point[] | null = null;
/** Waiting for the next game update. */
let handAction: PowerAction | null = null;
let handJump = false;
let lastJumpAt = -Infinity;
let lastAction: { action: PowerAction; at: number } | null = null;
let handsSeenAt = 0;
let recentActions: string[] = [];

const stats = { frames: 0, tracks: 0, trackMs: 0, since: performance.now() };

const powerSide = (): Side => (moveSide === 'Left' ? 'Right' : 'Left');

function log(text: string): void {
  recentActions = [text, ...recentActions].slice(0, UI.logSize);
  setText('log', recentActions.join(', '));
}

function setText(id: string, text: string): void {
  const target = element(id);
  if (target.textContent !== text) target.textContent = text;
}

function swapHands(): void {
  moveSide = powerSide();
  moveHand = new MoveHand();
  powerHand = new PowerHand();
  moveState = { walk: 0, block: false, jump: false };
  setText('power-side', `(${powerSide().toLowerCase()})`);
}

function setNeutral(): void {
  log(moveHand.setNeutral() ? 'Neutral set' : 'Show the move hand first');
}

/** Runs once per tracking result. */
function readHands(now: number): void {
  movePoints = identity.get(moveSide, now);
  powerPoints = identity.get(powerSide(), now);
  if (movePoints || powerPoints) handsSeenAt = now;

  if (video.videoHeight) moveHand.frameWidth = video.videoWidth / video.videoHeight;
  moveState = moveHand.update(movePoints, now);
  if (moveState.jump) {
    lastJumpAt = now;
    handJump = true;
  }
  handAction = powerHand.update(powerPoints && classifyShape(powerPoints), now) ?? handAction;
}

/** One fixed game update. */
function step(now: number): void {
  const hands = { move: moveState.walk, jump: handJump, block: moveState.block, action: handAction, charge: powerHand.charge };
  handAction = null;
  handJump = false;
  const intent = mergeIntents(hands, keyboard.take(now));
  const { action } = intent;
  if (action) {
    lastAction = { action, at: now };
    log(ACTION_NAMES[action]);
  }
  game.step(intent, GAME.stepMs);
}

function moveName(now: number): string {
  if (now - lastJumpAt < UI.actionFlashMs) return 'Jump';
  if (moveState.block) return 'Block';
  if (moveState.walk !== 0) return moveState.walk < 0 ? 'Walk left' : 'Walk right';
  return 'Stand still';
}

function powerName(now: number): string {
  if (!powerPoints) return 'Not visible';
  if (powerHand.charge >= 1) return 'Charged! Open hand';
  if (powerHand.charge > 0) return 'Charging...';
  if (lastAction && now - lastAction.at < UI.actionFlashMs) return ACTION_NAMES[lastAction.action];
  return powerHand.shape.current ? SHAPE_NAMES[powerHand.shape.current] : '-';
}

function fingerText(points: Point[] | null): string {
  if (!points) return '';
  const names = ['index', 'middle', 'ring', 'pinky'];
  const up = extendedFingers(points).flatMap((extended, i) => (extended ? [names[i]] : []));
  return `(fingers up: ${up.join(', ') || 'none'})`;
}

/** The element around the power hand: the charge, or the last cast fading out. */
function auraNow(now: number): { element: AuraElement | null; strength: number } {
  if (powerHand.charge > 0) return { element: 'blackhole', strength: 0.3 + 0.7 * powerHand.charge };
  if (!lastAction || lastAction.action === 'strike') return { element: null, strength: 0 };
  return { element: lastAction.action, strength: Math.max(0, 1 - (now - lastAction.at) / EFFECTS.auraMs) };
}

function renderArena(): void {
  arenaCtx.setTransform(1, 0, 0, 1, 0, 0);
  arenaCtx.fillStyle = '#070409';
  arenaCtx.fillRect(0, 0, ARENA.width, ARENA.height);
  effects.applyShake(arenaCtx);
  arena.draw(arenaCtx);
  fighterView.draw(arenaCtx);
  effects.draw(arenaCtx, game.powers);
}

function renderPreview(now: number, dt: number): void {
  const hands: HandView[] = [];
  const power = powerName(now);
  if (movePoints) {
    hands.push({ points: movePoints, isPower: false, color: '#7fe3b4', element: null, strength: 0, charge: 0, label: moveName(now) });
  }
  if (powerPoints) {
    hands.push({ points: powerPoints, isPower: true, color: '#ffc46b', ...auraNow(now), charge: powerHand.charge, label: power });
  }
  const { neutral, palm } = moveHand;
  drawPreview(previewCtx, video, hands, neutral && { point: neutral, palm }, aura, dt);
  setText('power-name', power);
  setText('power-fingers', fingerText(powerPoints));
  element('hint').hidden = now - handsSeenAt < UI.showHandsMs;
}

function updateStats(now: number): void {
  stats.frames++;
  const elapsed = now - stats.since;
  if (elapsed < 1000) return;
  const perSecond = (n: number) => Math.round((n * 1000) / elapsed);
  const tracking = tracker && stats.tracks
    ? `, tracking ${perSecond(stats.tracks)}/s, ${(stats.trackMs / stats.tracks).toFixed(0)} ms each (${tracker.delegate})`
    : '';
  setText('stats', `${perSecond(stats.frames)} fps${tracking}`);
  Object.assign(stats, { frames: 0, tracks: 0, trackMs: 0, since: now });
}

let lastFrame = performance.now();
let owedMs = 0;

function frame(): void {
  const now = performance.now();
  const elapsed = Math.min(now - lastFrame, GAME.maxFrameMs);
  lastFrame = now;

  for (owedMs += elapsed; owedMs >= GAME.stepMs; owedMs -= GAME.stepMs) step(now);
  const dt = elapsed / 1000;
  arena.update(dt);
  const events = game.takeEvents();
  fighterView.update(dt, events, owedMs / 1000);
  effects.update(dt, game.powers, events);
  renderArena();
  if (tracker) {
    void tracker.send(video, now);
    renderPreview(now, dt);
  }
  updateStats(now);
  requestAnimationFrame(frame);
}

function stopHands(text: string): void {
  tracker = null;
  identity = new HandIdentity();
  powerHand = new PowerHand();
  moveState = { walk: 0, block: false, jump: false };
  movePoints = powerPoints = null;
  const stream = video.srcObject;
  if (stream instanceof MediaStream) stream.getTracks().forEach((track) => track.stop());
  message.textContent = `${text} You can still play with the keyboard.`;
  startButton.textContent = 'Try again';
  startButton.hidden = false;
  element('overlay').hidden = false;
  element('hint').hidden = true;
}

async function start(): Promise<void> {
  startButton.hidden = true;
  // Give the keyboard back to the game.
  startButton.blur();
  try {
    message.textContent = 'Waiting for the camera. Choose Allow if the browser asks.';
    await startCamera(video);
    message.textContent = 'Loading hand tracking...';
    const ready = await HandTracker.create();
    ready.onError = (text) => stopHands(`Hand tracking stopped: ${text}`);
    ready.onHands = (hands, at, costMs) => {
      stats.tracks++;
      stats.trackMs += costMs;
      identity.update(hands, at);
      readHands(at);
    };
    handsSeenAt = performance.now();
    element('overlay').hidden = true;
    tracker = ready;
  } catch (error) {
    console.error(error);
    stopHands(error instanceof Error ? error.message : 'Hand tracking could not start.');
  }
}

setText('power-side', `(${powerSide().toLowerCase()})`);
startButton.addEventListener('click', () => void start());
element('neutral').addEventListener('click', setNeutral);
element('swap').addEventListener('click', swapHands);
window.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  keyboard.press(event.code, performance.now());
  if (event.code === 'KeyN') setNeutral();
  if (event.code === 'KeyX') swapHands();
});
window.addEventListener('keyup', (event) => keyboard.release(event.code, performance.now()));
window.addEventListener('blur', () => keyboard.cancel());
requestAnimationFrame(frame);
