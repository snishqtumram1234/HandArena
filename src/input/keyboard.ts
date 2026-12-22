import { GESTURE } from '../config';
import type { PlayerIntent, PowerAction } from '../game/intent';

/** K fire, L lightning, hold and release I for a black hole. */
export class KeyboardPower {
  private action: PowerAction | null = null;
  private chargeSince: number | null = null;

  press(code: string, now: number): void {
    if (code === 'KeyK') this.action = 'fire';
    if (code === 'KeyL') this.action = 'lightning';
    if (code === 'KeyI') this.chargeSince ??= now;
  }

  release(code: string, now: number): void {
    if (code !== 'KeyI') return;
    if (this.charge(now) >= 1) this.action = 'blackhole';
    this.cancel();
  }

  /** Drops the charge, for example when the window loses focus. */
  cancel(): void {
    this.chargeSince = null;
  }

  /** Reading the intent uses up the action, so each press casts once. */
  take(now: number): PlayerIntent {
    const { action } = this;
    this.action = null;
    return { action, charge: this.charge(now) };
  }

  private charge(now: number): number {
    return this.chargeSince === null ? 0 : Math.min(1, (now - this.chargeSince) / GESTURE.chargeMs);
  }
}
