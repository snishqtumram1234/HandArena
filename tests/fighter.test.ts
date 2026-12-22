import { describe, expect, it } from 'vitest';
import { ARENA, FIGHTER, GAME } from '../src/config';
import { Fighter } from '../src/game/fighter';
import { Game } from '../src/game/game';
import { IDLE, mergeIntents } from '../src/game/intent';
import type { PlayerIntent } from '../src/game/intent';

/** Holds an intent for a while. Jump and action are sent on the first update only. */
function hold(target: { step(intent: PlayerIntent, dtMs: number): unknown }, intent: Partial<PlayerIntent>, ms: number): void {
  for (let t = 0; t < ms; t += GAME.stepMs) {
    target.step({ ...IDLE, ...intent, ...(t > 0 && { jump: false, action: null }) }, GAME.stepMs);
  }
}

describe('Fighter', () => {
  it('walks both ways, stops, and stays inside the arena', () => {
    const fighter = new Fighter();
    hold(fighter, { move: 1 }, 500);
    expect(fighter.x).toBeGreaterThan(FIGHTER.startX + 100);
    hold(fighter, {}, 300);
    expect(fighter.vx).toBe(0);
    hold(fighter, { move: -1 }, 5000);
    expect(fighter.x).toBe(FIGHTER.minX);
    hold(fighter, { move: 1 }, 5000);
    expect(fighter.x).toBe(FIGHTER.maxX);
  });

  it('jumps high enough to clear a fireball and lands once', () => {
    const fighter = new Fighter();
    let highest = ARENA.groundY;
    fighter.step({ ...IDLE, jump: true }, GAME.stepMs);
    for (let t = 0; t < 1200; t += GAME.stepMs) {
      fighter.step(IDLE, GAME.stepMs);
      highest = Math.min(highest, fighter.y);
    }
    expect(ARENA.groundY - highest).toBeGreaterThan(FIGHTER.hand.y + 25);
    expect(fighter.y).toBe(ARENA.groundY);
    expect(fighter.events.map((e) => e.type)).toEqual(['jump', 'land']);
  });

  it('cannot jump again in the air', () => {
    const fighter = new Fighter();
    hold(fighter, { jump: true }, 300);
    hold(fighter, { jump: true }, 100);
    expect(fighter.events.filter((e) => e.type === 'jump')).toHaveLength(1);
  });

  it('stands still while blocking, and an action opens the guard', () => {
    const fighter = new Fighter();
    hold(fighter, { block: true, move: 1 }, 300);
    expect(fighter.blocking).toBe(true);
    expect(fighter.x).toBe(FIGHTER.startX);
    hold(fighter, { block: true, action: 'fire' }, 100);
    expect(fighter.blocking).toBe(false);
    hold(fighter, { block: true }, 500);
    expect(fighter.blocking).toBe(true);
  });

  it('lands one hit per strike', () => {
    const fighter = new Fighter();
    hold(fighter, { action: 'strike' }, 1000);
    expect(fighter.events.map((e) => e.type)).toEqual(['strike']);
    expect(fighter.act).toBeNull();
  });

  it('remembers an action that arrives just before it is free', () => {
    const fighter = new Fighter();
    hold(fighter, { action: 'strike' }, FIGHTER.busyMs.strike - 100);
    hold(fighter, { action: 'fire' }, 150);
    expect(fighter.act?.kind).toBe('fire');
  });

  it('forgets an action that arrives too early', () => {
    const fighter = new Fighter();
    hold(fighter, { action: 'lightning' }, 50);
    hold(fighter, { action: 'strike' }, 1000);
    expect(fighter.strikes).toBe(0);
  });
});

describe('Game', () => {
  it('casts from the hand, wherever the fighter is', () => {
    const game = new Game();
    hold(game, { move: 1 }, 600);
    hold(game, {}, 300);
    hold(game, { action: 'fire' }, 1);
    const cast = game.takeEvents().find((e) => e.type === 'fire-cast');
    expect(cast).toMatchObject(game.player.hand);
    expect(cast!.x).toBeGreaterThan(FIGHTER.startX + FIGHTER.hand.x);
  });
});

describe('mergeIntents', () => {
  it('combines hand and keyboard', () => {
    const hand: PlayerIntent = { ...IDLE, move: -1, charge: 0.4 };
    const keys: PlayerIntent = { ...IDLE, move: 1, block: true, action: 'fire' };
    expect(mergeIntents(hand, keys)).toEqual({ move: -1, jump: false, block: true, action: 'fire', charge: 0.4 });
  });
});
