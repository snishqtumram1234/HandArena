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
  walkStart: 0.7,
  walkStop: 0.45,
  /** Jump: rise this far within the window. */
  jumpRise: 0.7,
  jumpWindowMs: 180,
  jumpCooldownMs: 500,
  /** Phase 1 only: take neutral automatically after the hand is visible this long. */
  autoNeutralMs: 1000,
};

export const UI = { showHandsMs: 2000, actionFlashMs: 600, logSize: 7 };
