/** Things that happened in the game, for effects and sound to react to. */
export interface GameEvent {
  type:
    | 'jump' | 'land' | 'strike'
    | 'fire-cast' | 'fire-end'
    | 'bolt-warning' | 'bolt-strike'
    | 'orb-release' | 'orb-attach' | 'orb-burst';
  x: number;
  y: number;
}
