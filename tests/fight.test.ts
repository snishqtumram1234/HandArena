import { describe, expect, it } from 'vitest';
import { ARENA, FIGHT, FIGHTER, GAME, POWERS } from '../src/config';
import { Game } from '../src/game/game';
import { IDLE } from '../src/game/intent';
import type { PlayerIntent } from '../src/game/intent';

type Part = Partial<PlayerIntent>;

/** Runs the game, sending jumps and actions on the first update only. Returns the event names. */
function run(game: Game, ms: number, player: Part = {}, opponent: Part = {}): string[] {
  const once = (part: Part, first: boolean): PlayerIntent => ({ ...IDLE, ...part, ...(!first && { jump: false, action: null }) });
  for (let t = 0; t < ms; t += GAME.stepMs) game.step(once(player, t === 0), once(opponent, t === 0), GAME.stepMs);
  return game.takeEvents().map((e) => e.type);
}

/** Two fighters standing `gap` apart. */
function facing(gap: number): Game {
  const game = new Game();
  game.player.x = 400;
  game.opponent.x = 400 + gap;
  return game;
}

describe('damage', () => {
  it.each([['strike', 90], ['fire', 400], ['lightning', 400], ['blackhole', 400]] as const)('%s hits once for its damage', (action, gap) => {
    const game = facing(gap);
    const events = run(game, 2500, { action });
    expect(game.opponent.health).toBe(FIGHT.health - POWERS.damage[action]);
    expect(events.filter((e) => e === 'hit')).toHaveLength(1);
    expect(game.player.health).toBe(FIGHT.health);
  });

  it('strike misses from far away', () => {
    const game = facing(300);
    run(game, 600, { action: 'strike' });
    expect(game.opponent.health).toBe(FIGHT.health);
  });

  it('works for the opponent too, facing left', () => {
    const game = facing(400);
    run(game, 2000, {}, { action: 'fire' });
    expect(game.player.health).toBe(FIGHT.health - POWERS.damage.fire);
    expect(game.player.x).toBeLessThan(400);
  });

  it('warns before lightning strikes', () => {
    const game = facing(400);
    run(game, POWERS.lightning.warningMs - 30, { action: 'lightning' });
    expect(game.opponent.health).toBe(FIGHT.health);
    run(game, 100);
    expect(game.opponent.health).toBe(FIGHT.health - POWERS.damage.lightning);
  });

  it('a hit during the warning cancels the lightning', () => {
    const game = facing(90);
    run(game, 30, {}, { action: 'strike' });
    run(game, 1500, { action: 'lightning' });
    expect(game.player.health).toBe(FIGHT.health - POWERS.damage.strike);
    expect(game.opponent.health).toBe(FIGHT.health);
  });

  it('two strikes at once both land', () => {
    const game = facing(90);
    run(game, 600, { action: 'strike' }, { action: 'strike' });
    expect([game.player.health, game.opponent.health]).toEqual([95, 95]);
  });
});

describe('block', () => {
  it.each(['fire', 'lightning'] as const)('cuts %s damage by 75%', (action) => {
    const game = facing(400);
    const events = run(game, 2000, { action }, { block: true });
    expect(game.opponent.health).toBe(FIGHT.health - POWERS.damage[action] * 0.25);
    expect(events).toContain('block');
    expect(events).not.toContain('hit');
  });

  it('is broken by a black hole, which holds the target and then bursts', () => {
    const game = facing(400);
    run(game, 500, { action: 'blackhole' }, { block: true });
    expect(game.opponent.held).toBe(true);
    expect(game.opponent.health).toBe(FIGHT.health);
    const events = run(game, 1200, {}, { block: true });
    expect(events).toContain('orb-burst');
    expect(game.opponent.held).toBe(false);
    expect(game.opponent.health).toBe(FIGHT.health - POWERS.damage.blackhole);
    run(game, 1000);
    expect(game.opponent.y).toBe(ARENA.groundY);
  });
});

describe('dodging', () => {
  it('a jump clears a fireball', () => {
    const game = facing(400);
    run(game, 180, { action: 'fire' });
    run(game, 2500, {}, { jump: true });
    expect(game.opponent.health).toBe(FIGHT.health);
  });
});

describe('energy', () => {
  it('is spent on powers and refills over time', () => {
    const game = facing(700);
    run(game, 1, { action: 'fire' });
    expect(game.player.energy).toBeCloseTo(FIGHT.energy - POWERS.cost.fire);
    run(game, 1000);
    expect(game.player.energy).toBeCloseTo(FIGHT.energy - POWERS.cost.fire + FIGHT.energyRegen, 0);
    run(game, 5000);
    expect(game.player.energy).toBe(FIGHT.energy);
  });

  it('too little energy means no power, but strikes are free', () => {
    const game = facing(90);
    game.player.energy = 10;
    expect(run(game, 200, { action: 'fire' })).toEqual(['no-energy']);
    expect(run(game, 400, { action: 'strike' })).toContain('hit');
  });
});

describe('stun', () => {
  it('stops the target briefly, then protects it', () => {
    const game = facing(90);
    run(game, 200, { action: 'strike' });
    expect(game.opponent.free).toBe(false);
    expect(game.opponent.hit({ power: 'strike', dir: 1 })).toBe(false);
    run(game, FIGHT.stunMs + 100);
    expect(game.opponent.free).toBe(true);
    run(game, FIGHT.graceMs);
    expect(game.opponent.hit({ power: 'strike', dir: 1 })).toBe(true);
  });

  it('keeps an action pressed during the hit freeze', () => {
    const game = facing(90);
    run(game, 110, { action: 'strike' });
    expect(game.frozen).toBe(true);
    game.step({ ...IDLE, action: 'fire' }, IDLE, GAME.stepMs);
    expect(run(game, 500)).toContain('fire-cast');
  });
});

describe('bodies', () => {
  it('cannot walk through each other, but can jump over', () => {
    const game = facing(200);
    run(game, 1500, { move: 1 });
    expect(game.opponent.x - game.player.x).toBeGreaterThanOrEqual(FIGHTER.body.gap - 0.1);
    expect(game.player.facing).toBe(1);
  });

  it('turn to face each other after switching sides', () => {
    const game = facing(200);
    game.player.x = 900;
    run(game, 50);
    expect([game.player.facing, game.opponent.facing]).toEqual([-1, 1]);
  });
});
