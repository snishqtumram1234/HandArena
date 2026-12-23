import { SCENES, thumbnail } from '../render/arena';
import type { Scenery } from '../render/scenery/paint';

const KEY = 'elemental-shadow-arena.arena';

/** The row of arena pictures at the bottom. Remembers the choice on this device. */
export class ArenaPicker {
  private readonly buttons: HTMLButtonElement[];
  private current = 0;

  constructor(private readonly choose: (scenery: Scenery) => void) {
    this.buttons = SCENES.map((scenery, i) => {
      const button = document.createElement('button');
      const picture = document.createElement('canvas');
      picture.width = 288;
      picture.height = 162;
      const name = document.createElement('span');
      name.textContent = scenery.name;
      button.append(picture, name);
      button.addEventListener('click', () => {
        // Give the keyboard back to the game.
        button.blur();
        this.select(i);
      });
      // Painting takes a moment, so the game starts first.
      setTimeout(() => thumbnail(scenery, picture), 400 + i * 250);
      return button;
    });
    document.getElementById('arenas')!.append(...this.buttons);
    this.select(Math.max(0, SCENES.findIndex((s) => s.id === saved())));
  }

  next(): void {
    this.select((this.current + 1) % SCENES.length);
  }

  private select(index: number): void {
    this.current = index;
    this.buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
    this.choose(SCENES[index]);
    try {
      localStorage.setItem(KEY, SCENES[index].id);
    } catch {
      // Without storage the choice lasts until the page closes.
    }
  }
}

function saved(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}
