import { GESTURE } from '../config';
import { canAfford } from './game';
import type { Game } from './game';
import type { PowerAction } from './intent';

/**
 * Keeps casting fire or lightning while its gesture is still shown. A hit, a busy
 * moment or missing energy only delays the next cast.
 */
export class HeldCast {
  /** The power whose gesture is shown, if any. */
  power: 'fire' | 'lightning' | null = null;
  private finished = 0;
  /** Time until the next cast. Counts from the moment the last one happened. */
  private restMs = 0;

  start(action: PowerAction, game: Game): void {
    this.power = action === 'fire' || action === 'lightning' ? action : null;
    this.finished = game.playerPowers.finished;
    this.restMs = 0;
  }

  stop(): void {
    this.power = null;
  }

  /** Call once per game update. Returns the power to ask for now. */
  next(game: Game, dtMs: number): PowerAction | null {
    const { player, playerPowers } = game;
    if (!this.power) return null;
    this.restMs -= dtMs;
    if (playerPowers.finished !== this.finished) {
      this.finished = playerPowers.finished;
      this.restMs = GESTURE.castRepeatMs[this.power];
    }
    if (this.restMs > 0 || !player.free || player.act || playerPowers.bolts.length > 0) return null;
    return canAfford(player, this.power) ? this.power : null;
  }
}
