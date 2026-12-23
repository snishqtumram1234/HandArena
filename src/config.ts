/** All tuning values live here. Times are in milliseconds. */

export const CAMERA = { width: 640, height: 480, frameRate: 60 };

export const TRACKER = {
  wasmPath: '/wasm',
  modelPath: '/models/hand_landmarker.task',
  /** Tried first. The other one is the fallback. */
  delegate: 'GPU' as 'GPU' | 'CPU',
  /** A little below the default, so dim rooms and fast hands are not lost. */
  minDetectionConfidence: 0.4,
  minPresenceConfidence: 0.4,
  minTrackingConfidence: 0.4,
};

/** Distances here are in frame heights (the preview is 1 unit tall). */
export const IDENTITY = {
  /** Keep a lost hand's last state for this long. */
  holdLostMs: 200,
  /** Remember a lost hand's position for this long when matching. */
  rememberMs: 500,
  /** Cost added when the label disagrees with a remembered hand. */
  labelMismatchCost: 0.1,
  /** Cost of filling an empty slot with a matching / mismatching label. */
  newHandCost: 0.3,
  newHandMismatchCost: 0.8,
  /** Cost of two new hands being crossed. Decides when both get the same label. */
  crossedCost: 0.2,
  /** If labels disagree this long without a break, trust the label. */
  relabelMs: 800,
  /** Two detections closer than this many palm sizes are the same hand. */
  duplicatePalms: 0.4,
};

export const GESTURE = {
  /**
   * How far a finger reaches is (tip-wrist minus PIP-wrist) in palm sizes. It counts
   * as extended above the first value and as folded again below the second, so a
   * finger near the limit does not flicker.
   */
  extendedMargin: 0.2,
  foldedMargin: 0.1,
  /**
   * A finger must also reach this share of the longest one: index, middle, ring, pinky.
   * Ring and pinky often lift a little by themselves, and that must not change the gesture.
   */
  raisedShare: [0.5, 0.6, 0.62, 0.5],
  /** A finger that is already up may drop to this much of its share. */
  keepRaised: 0.8,
  /** Fingers changing reach faster than this, in palm sizes per second, are still on their way. */
  movingSpeed: 2.5,
  /** While fingers move, one to three raised fingers must last this long to count. */
  movingStableMs: 150,
  /**
   * A shape must last this long before it counts. One to three raised fingers wait
   * longer, because a hand that is opening passes through those shapes.
   */
  stableMs: { fist: 30, open: 30, point: 55, two: 55, three: 55, other: 55 },
  /** A gesture that is still shown repeats its attack this often, as long as there is energy. */
  strikeRepeatMs: 360,
  castRepeatMs: { fire: 750, lightning: 1000 },
  /** A hand that comes back this soon with the same shape does not cast again. */
  sameCastMs: 120,
  /** Fist hold needed for a black hole. */
  chargeMs: 700,
  /** Open palm is ignored for this long after a fist opens. */
  fistReleaseIgnoreMs: 400,
};

/** The hand check, which fits the finger limits to the player. */
export const CHECK = {
  /** Time to form a gesture, then how long it is measured. */
  prepareMs: 1300,
  measureMs: 1000,
  /** A longer pause between tracking results does not count as time spent. */
  maxGapMs: 150,
  /** A finger's raised and folded reach must differ by this much, in palm sizes, to be trusted. */
  minGap: 0.15,
  /** Space above and below the middle, as a share of the gap, so a finger does not flicker. */
  hysteresis: 0.1,
  /** Gestures read correctly less often than this are marked weak. */
  weakBelow: 0.8,
  /** Below this many tracking results per second, say that it is slow. */
  slowTracking: 25,
};

export const MOVE = {
  /** A jump that begins this soon after walking keeps going the same way. */
  runUpMs: 250,
  /** Three fingers that stay up jump again this often, a little after landing. */
  jumpRepeatMs: 850,
  /** A hand that comes back this soon with three fingers up does not jump again. */
  sameJumpMs: 120,
};

export const UI = {
  showHandsMs: 2000,
  /** Keyboard players are not asked to show their hands. */
  keyboardPlayMs: 5000,
  rematchAfterMs: 1500,
  actionFlashMs: 600,
  logSize: 7,
  /** Below this many camera frames per second, suggest more light. */
  slowCamera: 22,
};

/** World units: the arena is always 1280 x 720 and is scaled to the window. */
export const ARENA = { width: 1280, height: 720, groundY: 590 };

export const GAME = {
  /**
   * Shortest time between drawn frames. On a fast screen, drawing more often
   * takes the GPU away from hand tracking, so it is longer while the camera is on.
   */
  minFrameMs: 13,
  minFrameTrackingMs: 15.5,
  /** The slowly drifting background is redrawn this often, in seconds. */
  backgroundEvery: 0.1,
  stepMs: 1000 / 60,
  /** Longest catch-up after a slow frame or a hidden tab. */
  maxFrameMs: 100,
};

export const POWERS = {
  /** Powers that miss end this far from the arena's edge. */
  edge: 30,
  cost: { strike: 0, fire: 20, lightning: 30, blackhole: 60 },
  damage: { strike: 5, fire: 10, lightning: 14, blackhole: 25 },
  /** Knockback speed. */
  push: { strike: 230, fire: 340, lightning: 420, blackhole: 560 },
  /** Speeds are in world units per second. */
  fire: { speed: 620, radius: 12 },
  lightning: { warningMs: 250, strikeMs: 380 },
  /** Flies to the target, holds on to it, then bursts. */
  blackhole: { speed: 1250, holdMs: 750, radius: 22, steer: 260 },
};

/** Distances are in world units and speeds in world units per second. */
export const FIGHTER = {
  startX: 330,
  minX: 115,
  maxX: 1165,
  /** Size of the body for hits, and how close two fighters can stand. */
  body: { halfWidth: 26, height: 185, gap: 66 },
  walkSpeed: 310,
  /** Share of walking speed kept while charging a black hole. */
  chargeWalk: 0.8,
  /** Share of walking speed kept while a strike pulls back. */
  strikeWalk: 0.6,
  acceleration: 2800,
  /** Peak of about 200 units, high enough to clear a fireball. */
  jumpSpeed: 1070,
  gravity: 2860,
  landMs: 140,
  /** Where powers leave the body, measured from the feet. */
  hand: { x: 70, y: 150 },
  /** An input that arrives while busy still counts for this long. */
  bufferMs: 250,
  /** Powers wait longer, so one asked for while stunned still comes. */
  actionBufferMs: 450,
  /** How long each action keeps the fighter busy. */
  busyMs: { strike: 300, fire: 340, lightning: 470, blackhole: 360 },
  strike: { hitMs: 90, reach: 112, lunge: 190 },
};

export const FIGHT = {
  health: 100,
  energy: 100,
  /** Per second. */
  energyRegen: 12,
  /** Share of damage a block stops. */
  blockShare: 0.75,
  stunMs: 320,
  /** Safe time after the stun ends. */
  graceMs: 380,
  roundMs: 60_000,
  winsNeeded: 2,
  introMs: 1700,
  roundEndMs: 2900,
  /** The whole game stops this long on a hit, so it feels heavy. */
  freezeMs: { strike: 45, fire: 70, lightning: 90, blackhole: 130 },
  /** After a knockout, time runs this slowly for a moment. */
  koSpeed: 0.35,
  koSlowMs: 900,
};

/** The lessons before the sample match. */
export const TRAINING = {
  /** How long to walk each way. */
  walkMs: 700,
  /** How long "Well done" stays before the next lesson. */
  successMs: 1300,
  /** The dummy's shots in the block lesson. */
  firstShotMs: 1500,
  shotEveryMs: 2400,
  shotDistance: 330,
  /** The coach suggests saving for a black hole when this much energy is missing. */
  savingFrom: 15,
  /** A tip stays at least this long, so it can be read. */
  tipMs: 1100,
};

export type Difficulty = 'sample' | 'easy' | 'normal' | 'hard';

/** The opponent follows the same energy, busy-time and warning rules as the player. */
export const AI: Record<Difficulty, {
  /** Delay before it reacts to an attack it sees. */
  reactionMs: number;
  /** Chance to defend against each attack. */
  defend: number;
  /** Chance that a decision is an attack. */
  aggression: number;
  /** Time between decisions, shortest and longest. */
  thinkMs: [number, number];
}> = {
  sample: { reactionMs: 750, defend: 0.12, aggression: 0.28, thinkMs: [1300, 2300] },
  easy: { reactionMs: 480, defend: 0.25, aggression: 0.38, thinkMs: [800, 1500] },
  normal: { reactionMs: 240, defend: 0.65, aggression: 0.8, thinkMs: [260, 600] },
  hard: { reactionMs: 130, defend: 0.85, aggression: 0.95, thinkMs: [100, 260] },
};

/** How sharply the game is drawn: pixels per world unit. More looks better but slows hand tracking down. */
export const SCENERY = {
  scale: 1.25,
  minScale: 0.75,
  /** The picture shows more floor in a tall window and more on both sides in a wide one, within these shapes. */
  minShape: 1.6,
  maxShape: 2.2,
};

/** Visual tuning only: nothing here changes the fight. */
export const EFFECTS = {
  maxParticles: 1100,
  /** Share of particles kept while the camera is on, so effects do not slow down hand tracking. */
  trackingDetail: 0.4,
  /** Seconds between two drawings of a fighter's body while the camera is on. */
  trackingRedraw: 0.028,
  maxPreviewParticles: 160,
  /** Particles feel an orb's pull within this distance. */
  pullRadius: 380,
  pullStrength: 1500,
  shake: { strike: 5, block: 4, ko: 20, fire: 9, lightning: 13, attach: 8, blackhole: 22 },
  /** Used when the system asks for reduced motion. */
  reducedShake: 0,
  reducedLight: 0.35,
  /** How long the preview hand keeps glowing after a cast. */
  auraMs: 1000,
};
