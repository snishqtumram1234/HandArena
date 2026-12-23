import { ARENA, FIGHT, POWERS } from '../config';
import type { FighterId, GameEvent } from '../game/events';
import type { Fighter } from '../game/fighter';
import type { Match } from '../game/match';

const BAR = { width: 470, height: 24, margin: 26, top: 44 };
const COST_MARKS = [
  [POWERS.cost.fire, '#ff8a2a'],
  [POWERS.cost.lightning, '#5cb8ff'],
  [POWERS.cost.blackhole, '#b070ff'],
] as const;
const NAMES = ['YOU', 'VESK'];
const FONT = 'system-ui, sans-serif';

/** Health, energy, round wins, the clock and the big announcements. */
export class Hud {
  /** The pale bar that trails behind lost health. */
  private readonly trail = [FIGHT.health, FIGHT.health];
  /** Time left on the "not enough energy" blink, in seconds. */
  private readonly blink = [0, 0];

  update(dt: number, match: Match, events: GameEvent[]): void {
    for (const event of events) if (event.type === 'no-energy') this.blink[event.by] = 1;
    this.fighters(match).forEach((fighter, i) => {
      this.blink[i] = Math.max(0, this.blink[i] - dt);
      const gap = this.trail[i] - fighter.health;
      this.trail[i] = gap <= 0 ? fighter.health : this.trail[i] - Math.min(gap, (fighter.stunMs > 0 ? 0 : 55) * dt);
    });
  }

  draw(ctx: CanvasRenderingContext2D, match: Match): void {
    ctx.save();
    this.fighters(match).forEach((fighter, i) => this.drawSide(ctx, match, fighter, i as FighterId));
    if (match.phase !== 'practice' && match.phase !== 'training') this.drawClock(ctx, match);
    this.drawMessage(ctx, match);
    ctx.restore();
  }

  private fighters(match: Match): [Fighter, Fighter] {
    return [match.game.player, match.game.opponent];
  }

  /** Bars empty toward the middle of the screen's edges, mirrored for the right side. */
  private drawSide(ctx: CanvasRenderingContext2D, match: Match, fighter: Fighter, id: FighterId): void {
    ctx.save();
    if (id === 1) {
      ctx.translate(ARENA.width, 0);
      ctx.scale(-1, 1);
    }
    const { width, height, margin, top } = BAR;
    // The slanted end sits near the middle of the screen.
    const bar = (y: number, h: number, share: number, color: string) => {
      const right = margin + width * Math.max(0, share);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(margin, y);
      ctx.lineTo(right, y);
      ctx.lineTo(Math.max(margin, right - h * 0.5), y + h);
      ctx.lineTo(margin, y + h);
      ctx.fill();
    };
    const health = fighter.health / FIGHT.health;
    bar(top - 3, height + 6, 1.008, 'rgba(8, 4, 12, 0.72)');
    bar(top, height, this.trail[id] / FIGHT.health, '#f7e3c8');
    bar(top, height, health, health > 0.3 ? '#e2483d' : '#ff7a3a');
    bar(top, height * 0.35, health, 'rgba(255, 255, 255, 0.2)');

    const energyTop = top + height + 9;
    const energy = fighter.energy / FIGHT.energy;
    const short = this.blink[id] > 0 && Math.sin(this.blink[id] * 38) > 0;
    bar(energyTop - 2, 14, 0.71, short ? '#e2483d' : 'rgba(8, 4, 12, 0.72)');
    bar(energyTop, 10, energy * 0.7, '#ffc861');
    if (this.blink[id] > 0 && id === 0) {
      ctx.fillStyle = '#ffd9a0';
      ctx.font = `700 22px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('Not enough energy', margin, energyTop + 26);
    }
    // Marks show what each power costs, and light up when it is affordable.
    for (const [cost, color] of COST_MARKS) {
      ctx.globalAlpha = fighter.energy >= cost ? 1 : 0.35;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(margin + width * 0.7 * (cost / FIGHT.energy), energyTop + 17, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < match.winsNeeded; i++) {
      ctx.beginPath();
      ctx.arc(margin + width - 26 - i * 24, energyTop + 9, 7, 0, Math.PI * 2);
      ctx.fillStyle = i < match.wins[id] ? '#ffc861' : 'rgba(8, 4, 12, 0.72)';
      ctx.fill();
      ctx.strokeStyle = '#ffc861';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();

    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = '#fff3e2';
    ctx.textAlign = id === 0 ? 'left' : 'right';
    ctx.fillText(NAMES[id], id === 0 ? margin : ARENA.width - margin, top - 13);
  }

  private drawClock(ctx: CanvasRenderingContext2D, match: Match): void {
    const seconds = Math.ceil(match.timeMs / 1000);
    this.text(ctx, String(seconds), 262, 46, seconds <= 10 ? '#ff7a3a' : '#fff3e2');
  }

  private drawMessage(ctx: CanvasRenderingContext2D, match: Match): void {
    const { phase, phaseMs, winner } = match;
    if (phase === 'intro') {
      this.text(ctx, match.difficulty === 'sample' ? 'Sample match' : `Round ${match.round}`, 360, 84, '#fff3e2', pop(phaseMs));
    } else if (phase === 'fight' && phaseMs < 700) {
      this.text(ctx, 'Fight!', 360, 100, '#ffc861', pop(phaseMs), 1 - phaseMs / 700);
    } else if (phase === 'round-end') {
      this.text(ctx, match.timedOut ? 'Time up' : 'Knockout!', 350, 96, '#ffc861', pop(phaseMs));
      if (phaseMs > 700) {
        const result = winner === null ? 'Draw' : winner === 0 ? 'You win the round' : `${titled(NAMES[1])} wins the round`;
        this.text(ctx, result, 410, 36, '#fff3e2');
      }
    }
  }

  private text(ctx: CanvasRenderingContext2D, text: string, y: number, size: number, color: string, scale = 1, alpha = 1): void {
    ctx.save();
    ctx.translate(ARENA.width / 2, y);
    ctx.scale(scale, scale);
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.font = `800 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.16;
    ctx.strokeStyle = 'rgba(12, 5, 16, 0.85)';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }
}

/** Starts large and settles. */
const pop = (ms: number): number => 1 + 0.7 * Math.exp(-ms / 70);
const titled = (name: string): string => name[0] + name.slice(1).toLowerCase();
