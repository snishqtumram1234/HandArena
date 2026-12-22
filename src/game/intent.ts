export type PowerAction = 'strike' | 'fire' | 'lightning' | 'blackhole';

/** What a player wants to do. Hand tracking and keyboard both produce this. */
export interface PlayerIntent {
  /** -1 left, 0 still, 1 right. */
  move: -1 | 0 | 1;
  /** True only on the update where the jump begins. */
  jump: boolean;
  block: boolean;
  /** Set only on the update where the action begins. */
  action: PowerAction | null;
  /** Black hole charge, 0 to 1. */
  charge: number;
}

export const IDLE: Readonly<PlayerIntent> = { move: 0, jump: false, block: false, action: null, charge: 0 };

/** Joins hand and keyboard input. The hand wins when both move at once. */
export function mergeIntents(a: PlayerIntent, b: PlayerIntent): PlayerIntent {
  return {
    move: a.move || b.move,
    jump: a.jump || b.jump,
    block: a.block || b.block,
    action: a.action ?? b.action,
    charge: Math.max(a.charge, b.charge),
  };
}
