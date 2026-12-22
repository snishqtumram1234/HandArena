export type PowerAction = 'strike' | 'fire' | 'lightning' | 'blackhole';

/** What a player wants to do. Hand tracking and keyboard both produce this. */
export interface PlayerIntent {
  /** Set only on the update where the action begins. */
  action: PowerAction | null;
  /** Black hole charge, 0 to 1. */
  charge: number;
}
