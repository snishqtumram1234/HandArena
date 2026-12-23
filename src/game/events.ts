import type { PowerAction } from './intent';

export type FighterId = 0 | 1;

/** Things that happened in the game, for effects, the HUD and sound to react to. */
export interface GameEvent {
  type:
    | 'jump' | 'land' | 'strike' | 'no-energy'
    | 'hit' | 'block' | 'ko'
    | 'fire-cast' | 'fire-end'
    | 'bolt-warning' | 'bolt-strike'
    | 'orb-release' | 'orb-attach' | 'orb-burst';
  /** Whose event it is. For hits, blocks and knockouts this is the one who was hit. */
  by: FighterId;
  x: number;
  y: number;
  /** The way the attack or fighter points: 1 right, -1 left. */
  dir: 1 | -1;
  /** What caused a hit, block or knockout. */
  power?: PowerAction;
  /** Where a bolt starts. */
  fromX?: number;
}
