import { ARENA, FIGHT, FIGHTER, POWERS } from '../config';
import type { GameEvent } from './events';
import { Fighter } from './fighter';
import { IDLE } from './intent';
import type { PlayerIntent, PowerAction } from './intent';
import { Powers } from './powers';

const OPPONENT_X = ARENA.width - FIGHTER.startX;

/** Two fighters, their powers and what happens when they meet. */
export class Game {
  readonly player = new Fighter(0, FIGHTER.startX, 1);
  readonly opponent = new Fighter(1, OPPONENT_X, -1);
  readonly playerPowers = new Powers(0);
  readonly opponentPowers = new Powers(1);
  /** What happened in the last update only. */
  latest: GameEvent[] = [];
  private freezeMs = 0;
  private events: GameEvent[] = [];
  /** Presses that arrive during a freeze, so they are not lost. */
  private saved: { jump: boolean; action: PowerAction | null } = { jump: false, action: null };

  get powers(): Powers[] {
    return [this.playerPowers, this.opponentPowers];
  }

  get frozen(): boolean {
    return this.freezeMs > 0;
  }

  step(player: PlayerIntent, opponent: PlayerIntent, dtMs: number): void {
    this.latest = [];
    if (this.frozen) {
      this.freezeMs -= dtMs;
      this.saved = { jump: this.saved.jump || player.jump, action: player.action ?? this.saved.action };
      return;
    }
    const first = { ...player, jump: player.jump || this.saved.jump, action: player.action ?? this.saved.action };
    this.saved = { jump: false, action: null };

    const a = this.player;
    const b = this.opponent;
    this.face(a, b);
    this.face(b, a);
    const actionA = a.step(first, dtMs);
    const actionB = b.step(opponent, dtMs);
    this.separate();
    this.playerPowers.step(actionA, a, b, dtMs);
    this.opponentPowers.step(actionB, b, a, dtMs);
    // Work out both reaches first, so two strikes at once both land.
    const reachesB = this.strikeReaches(a, b);
    const reachesA = this.strikeReaches(b, a);
    if (reachesB) b.hit({ power: 'strike', dir: a.facing });
    if (reachesA) a.hit({ power: 'strike', dir: b.facing });
    this.collect();
  }

  reset(): void {
    this.player.reset(FIGHTER.startX, 1);
    this.opponent.reset(OPPONENT_X, -1);
    for (const powers of this.powers) powers.clear();
    this.freezeMs = 0;
    this.saved = { jump: IDLE.jump, action: IDLE.action };
  }

  /** Returns everything that happened since the last call. */
  takeEvents(): GameEvent[] {
    const { events } = this;
    this.events = [];
    return events;
  }

  private face(me: Fighter, other: Fighter): void {
    if (me.free && !me.act && me.grounded && Math.abs(other.x - me.x) > 4) me.facing = other.x > me.x ? 1 : -1;
  }

  private strikeReaches(from: Fighter, to: Fighter): boolean {
    const ahead = (to.x - from.x) * from.facing;
    return from.struck && ahead > -10 && ahead < FIGHTER.strike.reach + FIGHTER.body.halfWidth && Math.abs(to.y - from.y) < 130;
  }

  /** Stops two standing fighters from overlapping. */
  private separate(): void {
    const { player: a, opponent: b } = this;
    const { gap } = FIGHTER.body;
    if (a.held || b.held || a.state === 'down' || b.state === 'down') return;
    if (Math.abs(a.y - b.y) > FIGHTER.body.height * 0.8) return;
    const overlap = gap - Math.abs(a.x - b.x);
    if (overlap <= 0) return;
    const side = a.x <= b.x ? 1 : -1;
    const clamp = (x: number) => Math.max(FIGHTER.minX, Math.min(FIGHTER.maxX, x));
    a.x = clamp(a.x - (side * overlap) / 2);
    b.x = clamp(b.x + (side * overlap) / 2);
    // At a wall only one of them can move.
    const left = gap - Math.abs(a.x - b.x);
    if (left > 0.01) {
      a.x = clamp(a.x - side * left);
      b.x = clamp(a.x + side * gap);
    }
  }

  private collect(): void {
    for (const [fighter, powers] of [[this.player, this.playerPowers], [this.opponent, this.opponentPowers]] as const) {
      for (const event of fighter.events) {
        if (event.type === 'hit') {
          // The bolt never came, so its energy comes back.
          fighter.energy = Math.min(FIGHT.energy, fighter.energy + powers.cancelWarnings() * POWERS.cost.lightning);
          this.freezeMs = Math.max(this.freezeMs, FIGHT.freezeMs[event.power!]);
        }
      }
      this.latest.push(...fighter.events, ...powers.events);
      fighter.events = [];
      powers.events = [];
    }
    this.events.push(...this.latest);
  }
}

/** Whether a fighter can pay for an action right now. */
export const canAfford = (fighter: Fighter, action: PowerAction): boolean => fighter.energy >= POWERS.cost[action];
