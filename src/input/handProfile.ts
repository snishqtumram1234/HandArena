import { DEFAULT_LIMITS } from './handCheck';
import type { FingerLimits } from './gestures';
import type { Side } from './landmarks';

export type HandProfile = Record<Side, FingerLimits[]>;

const KEY = 'elemental-shadow-arena.hands';

export const defaultProfile = (): HandProfile => ({ Left: DEFAULT_LIMITS, Right: DEFAULT_LIMITS });

/** The finger limits saved on this device, or null if there are none. */
export function loadProfile(): HandProfile | null {
  try {
    const data: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return isProfile(data) ? data : null;
  } catch {
    return null;
  }
}

/** Saves a few numbers per finger, never pictures. Returns false if the browser refuses. */
export function saveProfile(profile: HandProfile | null): boolean {
  try {
    if (profile) localStorage.setItem(KEY, JSON.stringify(profile));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    return false;
  }
}

export function isProfile(data: unknown): data is HandProfile {
  if (typeof data !== 'object' || data === null) return false;
  const { Left, Right } = data as Record<string, unknown>;
  return [Left, Right].every(
    (hand) =>
      Array.isArray(hand) && hand.length === 4 &&
      hand.every((f) => Number.isFinite(f?.up) && Number.isFinite(f?.down) && f.up >= f.down),
  );
}
