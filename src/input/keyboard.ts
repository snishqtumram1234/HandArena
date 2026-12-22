import { GESTURE } from '../config';
import type { PlayerIntent, PowerAction } from '../game/intent';

const ACTIONS: Record<string, PowerAction> = { KeyJ: 'strike', KeyK: 'fire', KeyL: 'lightning' };

/** A/D move, W jump, S block, J strike, K fire, L lightning, hold and release I for a black hole. */
export class KeyboardInput {
  private readonly held = new Set<string>();
  private action: PowerAction | null = null;
  private jump = false;
  private chargeSince: number | null = null;

  press(code: string, now: number): void {
    this.held.add(code);
    if (code === 'KeyW') this.jump = true;
    if (code in ACTIONS) this.action = ACTIONS[code];
    if (code === 'KeyI') this.chargeSince ??= now;
  }

  release(code: string, now: number): void {
    this.held.delete(code);
    if (code !== 'KeyI') return;
    if (this.charge(now) >= 1) this.action = 'blackhole';
    this.chargeSince = null;
  }

  /** Lets go of everything, for example when the window loses focus. */
  cancel(): void {
    this.held.clear();
    this.chargeSince = null;
  }

  /** Reading the intent uses up the jump and action, so each press counts once. */
  take(now: number): PlayerIntent {
    const right = Number(this.held.has('KeyD')) - Number(this.held.has('KeyA'));
    const intent: PlayerIntent = {
      move: right as -1 | 0 | 1,
      jump: this.jump,
      block: this.held.has('KeyS'),
      action: this.action,
      charge: this.charge(now),
    };
    this.jump = false;
    this.action = null;
    return intent;
  }

  private charge(now: number): number {
    return this.chargeSince === null ? 0 : Math.min(1, (now - this.chargeSince) / GESTURE.chargeMs);
  }
}
