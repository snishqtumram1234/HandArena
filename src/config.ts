/** All tuning values live here. Times are in milliseconds. */

export const CAMERA = { width: 640, height: 480, frameRate: 30 };

export const TRACKER = {
  wasmPath: '/wasm',
  modelPath: '/models/hand_landmarker.task',
  minDetectionConfidence: 0.5,
  minPresenceConfidence: 0.5,
  minTrackingConfidence: 0.5,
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
  /** Finger is extended if (tip-wrist minus PIP-wrist) exceeds this many palm sizes. */
  extendedMargin: 0.18,
  /** A shape must last this long before it counts. */
  stableMs: 80,
  /** Fist hold needed for a black hole. */
  chargeMs: 700,
  /** Open palm is ignored for this long after a fist opens. */
  fistReleaseIgnoreMs: 400,
};

/** Move hand distances are in palm sizes. */
export const MOVE = {
  smoothingMs: 60,
  /** Start walking beyond this offset, stop again below the smaller one. */
  walkStart: 0.45,
  walkStop: 0.28,
  /** Keep neutral this far from the frame edge, so the whole hand stays visible while walking. */
  edgeRoom: 1,
  /** But never push neutral further in than this share of the frame width. */
  maxEdgeShare: 0.16,
  /** Jump: rise this far within the window. */
  jumpRise: 0.7,
  jumpWindowMs: 180,
  jumpCooldownMs: 500,
  /** Until calibration exists, neutral is set where the hand first rests this long. */
  restMs: 600,
  /** Moving further than this, in palm sizes, means the hand is not resting. */
  restRange: 0.25,
  /** A hand that was gone this long gets a new neutral when it comes back. */
  forgetNeutralMs: 1500,
};

export const UI = { showHandsMs: 2000, actionFlashMs: 600, logSize: 7 };

/** World units: the arena is always 1280 x 720 and is scaled to the window. */
export const ARENA = { width: 1280, height: 720, groundY: 590 };

export const GAME = {
  stepMs: 1000 / 60,
  /** Longest catch-up after a slow frame or a hidden tab. */
  maxFrameMs: 100,
};

export const POWERS = {
  /** How far powers reach until there is an opponent to hit. */
  endX: 1130,
  /** Speeds are in world units per second. */
  fire: { speed: 620 },
  lightning: { warningMs: 250, strikeMs: 380 },
  /** Flies to the target, holds on to it, then bursts. */
  blackhole: { speed: 1250, holdMs: 750 },
};

/** Distances are in world units and speeds in world units per second. */
export const FIGHTER = {
  startX: 250,
  minX: 90,
  maxX: 900,
  walkSpeed: 310,
  /** Share of walking speed kept while charging a black hole. */
  chargeWalk: 0.5,
  acceleration: 2800,
  /** Peak of about 200 units, high enough to clear a fireball. */
  jumpSpeed: 1070,
  gravity: 2860,
  landMs: 140,
  /** Where powers leave the body, measured from the feet. */
  hand: { x: 70, y: 150 },
  /** An input that arrives while busy still counts for this long. */
  bufferMs: 250,
  /** How long each action keeps the fighter busy. */
  busyMs: { strike: 300, fire: 340, lightning: 470, blackhole: 360 },
  strike: { hitMs: 90, reach: 100, lunge: 190 },
};

/** Visual tuning only: nothing here changes the fight. */
export const EFFECTS = {
  maxParticles: 1100,
  maxPreviewParticles: 160,
  /** Particles feel an orb's pull within this distance. */
  pullRadius: 380,
  pullStrength: 1500,
  shake: { fire: 9, lightning: 13, attach: 8, blackhole: 22 },
  /** Used when the system asks for reduced motion. */
  reducedShake: 0,
  reducedLight: 0.35,
  /** How long the preview hand keeps glowing after a cast. */
  auraMs: 1000,
};
