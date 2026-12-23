import { FIGHT } from '../config';
import type { Difficulty } from '../config';
import { Ai } from './ai';
import type { FighterId } from './events';
import { Game } from './game';
import { IDLE } from './intent';
import type { PlayerIntent } from './intent';
import { Training } from './training';

/** `practice` is the free play behind the menu and `training` the lessons. Nobody loses health in either. */
export type Phase = 'practice' | 'training' | 'intro' | 'fight' | 'round-end' | 'match-end';

/** Best of three rounds between the player and the AI. */
export class Match {
  readonly game = new Game();
  phase: Phase = 'practice';
  difficulty: Difficulty = 'easy';
  round = 1;
  wins: [number, number] = [0, 0];
  timeMs: number = FIGHT.roundMs;
  /** Time spent in the current phase. */
  phaseMs = 0;
  /** Who won the last round, or null for a draw. */
  winner: FighterId | null = null;
  timedOut = false;
  training = new Training();
  private ai = new Ai('easy');

  constructor(private readonly random: () => number = Math.random) {}

  /** The sample match after training is a single round. */
  get winsNeeded(): number {
    return this.difficulty === 'sample' ? 1 : FIGHT.winsNeeded;
  }

  startTraining(): void {
    this.leave();
    this.training = new Training();
    this.enter('training');
  }

  /** Back to free play. */
  leave(): void {
    this.game.reset();
    this.wins = [0, 0];
    this.round = 1;
    this.enter('practice');
  }

  start(difficulty: Difficulty): void {
    this.difficulty = difficulty;
    this.round = 1;
    this.wins = [0, 0];
    this.startRound();
  }

  /** How fast time should run: slow just after a knockout. */
  get speed(): number {
    const justOver = this.phase === 'round-end' && !this.timedOut && this.phaseMs < FIGHT.koSlowMs * FIGHT.koSpeed;
    return justOver ? FIGHT.koSpeed : 1;
  }

  step(intent: PlayerIntent, dtMs: number): void {
    const { game } = this;
    const { player, opponent } = game;
    if (!game.frozen) this.phaseMs += dtMs;
    switch (this.phase) {
      case 'practice':
        game.step(intent, IDLE, dtMs);
        this.refill();
        break;
      case 'training': {
        const { training } = this;
        game.step(intent, game.frozen ? IDLE : training.dummy(game, dtMs), dtMs);
        training.step(intent, game, dtMs);
        this.refill();
        // Nobody should wait for energy while learning.
        for (const fighter of [player, opponent]) fighter.energy = FIGHT.energy;
        if (!training.lesson) this.start('sample');
        break;
      }
      case 'intro':
        game.step(IDLE, IDLE, dtMs);
        if (this.phaseMs >= FIGHT.introMs) this.enter('fight');
        break;
      case 'fight':
        if (!game.frozen) this.timeMs = Math.max(0, this.timeMs - dtMs);
        // The AI also waits during a freeze.
        game.step(intent, game.frozen ? IDLE : this.ai.step(opponent, player, game.playerPowers, dtMs), dtMs);
        if (player.state === 'down' || opponent.state === 'down' || this.timeMs <= 0) this.endRound();
        break;
      case 'round-end':
        game.step(IDLE, IDLE, dtMs);
        if (this.phaseMs < FIGHT.roundEndMs) break;
        if (Math.max(...this.wins) >= this.winsNeeded) this.enter('match-end');
        else {
          this.round++;
          this.startRound();
        }
        break;
      case 'match-end':
        game.step(IDLE, IDLE, dtMs);
        break;
    }
  }

  private refill(): void {
    for (const fighter of [this.game.player, this.game.opponent]) fighter.health = FIGHT.health;
  }

  private startRound(): void {
    this.game.reset();
    this.ai = new Ai(this.difficulty, this.random);
    this.timeMs = FIGHT.roundMs;
    this.winner = null;
    this.timedOut = false;
    this.enter('intro');
  }

  private endRound(): void {
    const { player, opponent } = this.game;
    this.timedOut = player.state !== 'down' && opponent.state !== 'down';
    // A draw gives nobody the round, so another one follows.
    this.winner = player.health === opponent.health ? null : player.health > opponent.health ? 0 : 1;
    if (this.winner !== null) {
      this.wins[this.winner]++;
      const champion = this.winner === 0 ? player : opponent;
      champion.state = 'won';
      champion.stop();
    }
    this.enter('round-end');
  }

  private enter(phase: Phase): void {
    this.phase = phase;
    this.phaseMs = 0;
  }
}
