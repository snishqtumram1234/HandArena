import { ARENA, EFFECTS, GAME, SCENERY, UI } from './config';
import type { Difficulty } from './config';
import type { PowerAction } from './game/intent';
import { canAfford } from './game/game';
import { HeldCast } from './game/heldCast';
import { mergeIntents } from './game/intent';
import { Match } from './game/match';
import { startCamera } from './input/camera';
import { FingerReader, MoveHand, PowerHand, powerShape } from './input/gestures';
import type { MoveState, Shape } from './input/gestures';
import { HandCheck } from './input/handCheck';
import type { Role } from './input/handCheck';
import { HandIdentity } from './input/handIdentity';
import { defaultProfile, loadProfile, saveProfile } from './input/handProfile';
import { HandTracker } from './input/handTracker';
import { KeyboardInput } from './input/keyboard';
import type { Point, Side } from './input/landmarks';
import { Arena } from './render/arena';
import { FighterView, OPPONENT_LOOK, PLAYER_LOOK } from './render/fighterView';
import { HandAura } from './render/handAura';
import type { AuraElement } from './render/handAura';
import { Hud } from './render/hud';
import { PowerEffects } from './render/powerEffects';
import { drawPreview } from './render/preview';
import type { HandView } from './render/preview';
import { ArenaPicker } from './screens/arenaPicker';
import { HandCheckScreen } from './screens/handCheckScreen';
import { TrainingScreen } from './screens/trainingScreen';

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
  three: 'Three fingers',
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

const match = new Match();
const { game } = match;
const keyboard = new KeyboardInput();
const arena = new Arena();
const effects = new PowerEffects(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
const views = [
  new FighterView(game.opponent, OPPONENT_LOOK, arena.scenery.light),
  new FighterView(game.player, PLAYER_LOOK, arena.scenery.light),
];
const picker = new ArenaPicker((scenery) => {
  arena.choose(scenery);
  for (const fighter of views) fighter.setLight(scenery.light);
});
const trainingScreen = new TrainingScreen();
const hud = new Hud();
const aura = new HandAura();

let tracker: HandTracker | null = null;
let identity = new HandIdentity();
let moveSide: Side = 'Left';
const powerSide = (): Side => (moveSide === 'Left' ? 'Right' : 'Left');
let savedProfile = loadProfile();
let profile = savedProfile ?? defaultProfile();
let moveHand = new MoveHand(profile[moveSide]);
let powerHand = new PowerHand();
let powerFingers = new FingerReader(profile[powerSide()]);
/** Repeats fire and lightning while their gesture is shown. */
const heldCast = new HeldCast();
/** Set while the hand check runs. */
let check: HandCheck | null = null;
/** Set while its result is on screen. */
let checkResult = false;
let onBattery = false;
let moveState: MoveState = { walk: 0, block: false, jump: false };
let movePoints: Point[] | null = null;
let powerPoints: Point[] | null = null;
/** Waiting for the next game update. */
let handAction: PowerAction | null = null;
let handJump = false;
let lastJumpAt = -Infinity;
let lastAction: { action: PowerAction; at: number } | null = null;
let handsSeenAt = 0;
let lastKeyAt = -Infinity;
let recentActions: string[] = [];

const stats = { frames: 0, tracks: 0, trackMs: 0, since: performance.now() };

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
  resetHands();
  setText('power-side', `(${powerSide().toLowerCase()})`);
  if (check) startCheck();
}

/** Forgets every gesture in progress and uses the current finger limits. */
function resetHands(): void {
  moveHand = new MoveHand(profile[moveSide]);
  powerHand = new PowerHand();
  powerFingers = new FingerReader(profile[powerSide()]);
  moveState = { walk: 0, block: false, jump: false };
  handAction = null;
  handJump = false;
}

const sides = (): Record<Role, Side> => ({ move: moveSide, power: powerSide() });

function startCheck(): void {
  if (!tracker || (match.phase !== 'practice' && match.phase !== 'match-end')) return;
  resetHands();
  checkResult = false;
  check = new HandCheck({ move: profile[moveSide], power: profile[powerSide()] });
}

function closeCheck(): void {
  check = null;
  checkResult = false;
  checkScreen.hide();
  resetHands();
}

function finishCheck(done: HandCheck): void {
  const result = done.result();
  profile = moveSide === 'Left'
    ? { Left: result.limits.move, Right: result.limits.power }
    : { Left: result.limits.power, Right: result.limits.move };
  const saved = saveProfile(profile);
  savedProfile = profile;
  check = null;
  checkResult = true;
  resetHands();
  checkScreen.showResult(result, sides(), saved, onBattery);
}

const checkScreen = new HandCheckScreen({
  close: closeCheck,
  again: startCheck,
  reset: () => {
    saveProfile(null);
    savedProfile = null;
    profile = defaultProfile();
    closeCheck();
  },
});

/** Runs once per tracking result. */
function readHands(now: number): void {
  movePoints = identity.get(moveSide, now);
  powerPoints = identity.get(powerSide(), now);
  if (movePoints || powerPoints) handsSeenAt = now;

  if (check) {
    const { step } = check;
    const seen = { move: movePoints, power: powerPoints };
    check.update(seen, now);
    if (!check.step) finishCheck(check);
    else if (step) checkScreen.showStep(check, sides(), seen[step.role] !== null, seen[step.role === 'move' ? 'power' : 'move'] !== null);
    return;
  }
  // The result stays until a button is pressed, and gestures wait until then.
  if (checkResult) return;

  moveState = moveHand.update(movePoints, now);
  if (moveState.jump) {
    lastJumpAt = now;
    handJump = true;
  }
  powerFingers.update(powerPoints, now);
  const action = powerHand.update(powerPoints && powerShape(powerFingers.shape), now, powerFingers.moving);
  if (action) handAction = action;
}

/** The charge to show and use. Zero when there is not enough energy for a black hole. */
const handCharge = (): number => (canAfford(game.player, 'blackhole') ? powerHand.charge : 0);

/** One fixed game update. */
function step(now: number): void {
  // Without the energy for a black hole, opening the fist casts fire instead of nothing.
  if (handAction === 'blackhole' && !canAfford(game.player, 'blackhole')) handAction = 'fire';
  if (handAction) heldCast.start(handAction, game);
  const { power } = heldCast;
  if (power && powerHand.shape.current !== (power === 'fire' ? 'open' : 'two')) heldCast.stop();
  // Between rounds and on the result screen, only a new gesture counts.
  const playing = match.phase === 'fight' || match.phase === 'practice' || match.phase === 'training';
  const action = handAction ?? (playing ? heldCast.next(game, GAME.stepMs) : null);
  const hands = { move: moveState.walk, jump: handJump, block: moveState.block, action, charge: handCharge() };
  handAction = null;
  handJump = false;
  const intent = mergeIntents(hands, keyboard.take(now));
  if (intent.action && canAfford(game.player, intent.action)) {
    lastAction = { action: intent.action, at: now };
    log(ACTION_NAMES[intent.action]);
  }
  // An open palm on the result screen asks for a rematch, so no keyboard is needed.
  if (match.phase === 'match-end' && match.phaseMs > UI.rematchAfterMs && intent.action === 'fire') match.start(match.difficulty);
  else match.step(intent, GAME.stepMs);
}

function moveName(now: number): string {
  if (check || checkResult) return `${moveSide} hand`;
  if (now - lastJumpAt < UI.actionFlashMs) return 'Jump';
  if (moveState.block) return 'Block';
  if (moveState.walk !== 0) return moveState.walk < 0 ? 'Walk left' : 'Walk right';
  return 'Stand still';
}

function powerName(now: number): string {
  if (!powerPoints) return 'Not visible';
  if (check || checkResult) return `${powerSide()} hand`;
  const { power } = heldCast;
  if (power && !canAfford(game.player, power)) return `${ACTION_NAMES[power]}: wait for energy`;
  if (handCharge() >= 1) return 'Charged! Open hand';
  if (handCharge() > 0) return 'Charging...';
  if (lastAction && now - lastAction.at < UI.actionFlashMs) return ACTION_NAMES[lastAction.action];
  return powerHand.shape.current ? SHAPE_NAMES[powerHand.shape.current] : '-';
}

function fingerText(points: Point[] | null): string {
  if (!points) return '';
  const names = ['index', 'middle', 'ring', 'pinky'];
  const up = powerFingers.up.flatMap((extended, i) => (extended ? [names[i]] : []));
  return `(fingers up: ${up.join(', ') || 'none'})`;
}

/** The element around the power hand: the charge, or the last cast fading out. */
function auraNow(now: number): { element: AuraElement | null; strength: number } {
  if (handCharge() > 0) return { element: 'blackhole', strength: 0.3 + 0.7 * handCharge() };
  if (!lastAction || lastAction.action === 'strike') return { element: null, strength: 0 };
  return { element: lastAction.action, strength: Math.max(0, 1 - (now - lastAction.at) / EFFECTS.auraMs) };
}

/** Visible size in world units. */
const view = { width: ARENA.width, height: ARENA.height };

/** World units to pixels, with the arena in the middle of a wide window. */
function useWorld(): void {
  const { width } = arenaCtx.canvas;
  const scale = width / view.width;
  arenaCtx.setTransform(scale, 0, 0, scale, (width - ARENA.width * scale) / 2, 0);
}

/** Fills the window without stretching the picture. */
function fitWindow(): void {
  const { innerWidth, innerHeight } = window;
  const shape = Math.max(SCENERY.minShape, Math.min(SCENERY.maxShape, innerWidth / innerHeight));
  const height = Math.min(innerHeight, innerWidth / shape);
  const stage = element('stage');
  stage.style.height = `${height}px`;
  stage.style.width = `${height * shape}px`;
  view.width = Math.max(ARENA.width, ARENA.height * shape);
  view.height = view.width / shape;
  // Never draw more pixels than the screen shows.
  const scale = Math.max(SCENERY.minScale, Math.min(SCENERY.scale, (height * devicePixelRatio) / view.height));
  arenaCtx.canvas.width = Math.round(view.width * scale);
  arenaCtx.canvas.height = Math.round(view.height * scale);
  arena.resize(view.width, view.height);
}

function toggleFullScreen(): void {
  const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
  change.catch(() => log('Full screen is not allowed here'));
}

function renderArena(): void {
  arenaCtx.setTransform(1, 0, 0, 1, 0, 0);
  arenaCtx.fillStyle = '#070409';
  arenaCtx.fillRect(0, 0, arenaCtx.canvas.width, arenaCtx.canvas.height);
  useWorld();
  effects.applyShake(arenaCtx);
  arena.draw(arenaCtx);
  for (const fighter of views) fighter.draw(arenaCtx);
  effects.draw(arenaCtx, game.powers);
  // The HUD does not shake.
  useWorld();
  hud.draw(arenaCtx, match);
}

function renderPreview(now: number, dt: number): void {
  const hands: HandView[] = [];
  const power = powerName(now);
  if (movePoints) {
    hands.push({ points: movePoints, isPower: false, color: '#7fe3b4', element: null, strength: 0, charge: 0, label: moveName(now) });
  }
  if (powerPoints) {
    hands.push({ points: powerPoints, isPower: true, color: '#ffc46b', ...auraNow(now), charge: handCharge(), label: power });
  }
  drawPreview(previewCtx, video, hands, aura, dt);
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
    ? `, camera ${perSecond(tracker.cameraFrames)}/s, tracking ${perSecond(stats.tracks)}/s, ${(stats.trackMs / stats.tracks).toFixed(0)} ms each (${tracker.delegate})`
    : '';
  setText('stats', `${perSecond(stats.frames)} fps${tracking}`);
  if (tracker) {
    element('light').hidden = perSecond(tracker.cameraFrames) >= UI.slowCamera;
    tracker.cameraFrames = 0;
  }
  Object.assign(stats, { frames: 0, tracks: 0, trackMs: 0, since: now });
}

/** True when someone playing by hand has left the camera's view. */
function handsMissing(now: number): boolean {
  const fighting = match.phase === 'intro' || match.phase === 'fight';
  return fighting && tracker !== null && now - handsSeenAt > UI.showHandsMs && now - lastKeyAt > UI.keyboardPlayMs;
}

/** The level buttons, shown before a match and after it. */
function showMenu(): void {
  const over = match.phase === 'match-end';
  const hidden = check !== null || checkResult || (!over && match.phase !== 'practice');
  element('menu').hidden = hidden;
  element('arenas').hidden = hidden;
  element('camera-off').hidden = !tracker;
  element('leave').hidden = match.phase === 'practice';
  element('check-start').hidden = !tracker;
  if (hidden) return;
  const won = match.wins[0] > match.wins[1];
  setText('menu-title', over ? (won ? 'You win the match!' : match.difficulty === 'sample' ? 'Good try!' : 'Vesk wins the match') : 'Choose your opponent');
  setText('menu-note', over && match.difficulty === 'sample'
    ? 'Now you know every move. Pick a level, or show an open palm to try the sample match again.'
    : over
    ? `Rounds ${match.wins[0]} to ${match.wins[1]}. Show an open palm or press Enter for a rematch.`
    : tracker && !savedProfile
      ? 'New here? Do the 1 minute hand check, then Training.'
      : 'New here? Start with Training. It ends with a sample match.');
}

function startMatch(difficulty: Difficulty): void {
  if (check || checkResult) return;
  if (match.phase === 'practice' || match.phase === 'match-end') match.start(difficulty);
}

function startTraining(): void {
  if (check || checkResult) return;
  if (match.phase === 'practice' || match.phase === 'match-end') match.startTraining();
}

function leaveMatch(): void {
  if (match.phase === 'practice') return;
  match.leave();
  resetHands();
}

function showTraining(now: number): void {
  trainingScreen.show(match, sides(), {
    move: { seen: movePoints !== null, shape: moveHand.shape.current },
    power: { seen: powerPoints !== null, shape: powerHand.shape.current },
  }, tracker !== null, now);
}

let lastFrame = performance.now();
let owedMs = 0;
let previewFrame = -1;
let previewDt = 0;

function frame(): void {
  requestAnimationFrame(frame);
  const now = performance.now();
  if (now - lastFrame < (tracker ? GAME.minFrameTrackingMs : GAME.minFrameMs)) return;
  const paused = handsMissing(now);
  const elapsed = paused ? 0 : Math.min(now - lastFrame, GAME.maxFrameMs) * match.speed;
  lastFrame = now;

  for (owedMs += elapsed; owedMs >= GAME.stepMs; owedMs -= GAME.stepMs) step(now);
  const dt = elapsed / 1000;
  arena.update(dt);
  const events = game.takeEvents();
  const ahead = game.frozen ? 0 : owedMs / 1000;
  // Bodies hold still during a hit freeze, while sparks keep flying.
  for (const fighter of views) {
    fighter.redrawSeconds = tracker ? EFFECTS.trackingRedraw : 0;
    fighter.update(game.frozen ? 0 : dt, events, ahead);
  }
  hud.update(dt, match, events);
  effects.detail = tracker ? EFFECTS.trackingDetail : 1;
  effects.update(dt, game.powers, events);
  renderArena();
  // The preview only changes when the camera sends a new frame.
  previewDt += dt;
  if (tracker && tracker.cameraFrames !== previewFrame) {
    previewFrame = tracker.cameraFrames;
    renderPreview(now, previewDt);
    previewDt = 0;
  }
  showMenu();
  showTraining(now);
  element('paused').hidden = !paused;
  updateStats(now);
}

function stopHands(text: string): void {
  tracker?.stop();
  tracker = null;
  identity = new HandIdentity();
  closeCheck();
  movePoints = powerPoints = null;
  const stream = video.srcObject;
  if (stream instanceof MediaStream) stream.getTracks().forEach((track) => track.stop());
  video.srcObject = null;
  // Do not leave the last camera picture on the page.
  previewCtx.clearRect(0, 0, previewCtx.canvas.width, previewCtx.canvas.height);
  message.textContent = `${text} You can still play with the keyboard.`;
  startButton.textContent = 'Try again';
  startButton.hidden = false;
  element('overlay').hidden = false;
  element('hint').hidden = true;
}

function cameraOff(): void {
  if (!tracker) return;
  stopHands('The camera is off.');
  startButton.textContent = 'Start camera';
}

async function start(): Promise<void> {
  startButton.hidden = true;
  // Give the keyboard back to the game.
  startButton.blur();
  try {
    message.textContent = 'Waiting for the camera. Choose Allow if the browser asks.';
    await startCamera(video);
    message.textContent = 'Loading hand tracking...';
    const ready = await HandTracker.create(video);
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
    ready.start();
  } catch (error) {
    console.error(error);
    stopHands(error instanceof Error ? error.message : 'Hand tracking could not start.');
  }
}

/** Laptops slow down on battery. Browsers without this feature never report it. */
async function watchBattery(): Promise<void> {
  const { getBattery } = navigator as Navigator & { getBattery?: () => Promise<EventTarget & { charging: boolean }> };
  try {
    const battery = await getBattery?.call(navigator);
    if (!battery) return;
    const read = () => (onBattery = !battery.charging);
    read();
    battery.addEventListener('chargingchange', read);
  } catch {
    // The tip is optional.
  }
}

setText('power-side', `(${powerSide().toLowerCase()})`);
startButton.addEventListener('click', () => void start());
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-level]')) {
  button.addEventListener('click', () => {
    button.blur();
    startMatch(button.dataset.level as Difficulty);
  });
}
const toggleHelp = () => (element('help').hidden = !element('help').hidden);
const onClick = (id: string, action: () => void) => {
  const button = element<HTMLButtonElement>(id);
  button.addEventListener('click', () => {
    // Give the keyboard back to the game.
    button.blur();
    action();
  });
};
onClick('swap', swapHands);
onClick('camera-off', cameraOff);
onClick('train', startTraining);
onClick('skip', () => match.training.skip());
onClick('leave', leaveMatch);
onClick('controls', toggleHelp);
onClick('next-arena', () => picker.next());
onClick('fullscreen', toggleFullScreen);
element('fullscreen').hidden = !document.fullscreenEnabled;
document.addEventListener('fullscreenchange', () => {
  setText('fullscreen', document.fullscreenElement ? 'Exit full screen (F)' : 'Full screen (F)');
});
window.addEventListener('resize', fitWindow);
fitWindow();
onClick('check-start', startCheck);
void watchBattery();
window.addEventListener('keydown', (event) => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  // Let a focused button handle its own Enter and Space.
  if (event.target instanceof HTMLButtonElement && (event.code === 'Enter' || event.code === 'Space')) return;
  lastKeyAt = performance.now();
  keyboard.press(event.code, lastKeyAt);
  if (event.code === 'Digit1') startMatch('easy');
  if (event.code === 'Digit2') startMatch('normal');
  if (event.code === 'Digit3') startMatch('hard');
  if (event.code === 'Enter' && match.phase === 'match-end') startMatch(match.difficulty);
  if (event.code === 'KeyX' && !checkResult) swapHands();
  if (event.code === 'KeyH' && !check) startCheck();
  if (event.code === 'KeyV') cameraOff();
  if (event.code === 'KeyT') startTraining();
  if (event.code === 'KeyN' && match.phase === 'training') match.training.skip();
  if (event.code === 'KeyM') leaveMatch();
  if (event.code === 'KeyC') toggleHelp();
  if (event.code === 'KeyB') picker.next();
  if (event.code === 'KeyF') toggleFullScreen();
  if (event.code === 'Escape' && (check || checkResult)) closeCheck();
});
window.addEventListener('keyup', (event) => keyboard.release(event.code, performance.now()));
window.addEventListener('blur', () => keyboard.cancel());
requestAnimationFrame(frame);
