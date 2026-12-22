import type { GameEvent } from './events';
import { Fighter } from './fighter';
import type { PlayerIntent } from './intent';
import { Powers } from './powers';

/** The fighter and the powers they cast. */
export class Game {
  readonly player = new Fighter();
  readonly powers = new Powers();

  step(intent: PlayerIntent, dtMs: number): void {
    const action = this.player.step(intent, dtMs);
    this.powers.step(action, this.player.charge, this.player.hand, dtMs);
  }

  /** Returns everything that happened since the last call. */
  takeEvents(): GameEvent[] {
    const events = [...this.player.events, ...this.powers.events];
    this.player.events = [];
    this.powers.events = [];
    return events;
  }
}
