import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { pixelText, setTextColor } from './font';

export interface MenuItem {
  /** A function, so labels like "SHAKE: ON" can change after being chosen. */
  label: () => string;
  action: () => void;
}

const ROW_H = 24;

/**
 * A vertical keyboard menu: Up/Down (or W/S) moves the cursor,
 * Enter/Space/J chooses, Esc calls onBack if given.
 * Used by the start screen and the pause screen so they behave identically.
 */
export class MenuList {
  private index = 0;
  private texts: Phaser.GameObjects.BitmapText[];
  private cursor: Phaser.GameObjects.BitmapText;

  constructor(
    scene: Phaser.Scene,
    private x: number,
    private y: number,
    private items: MenuItem[],
    onBack?: () => void,
  ) {
    this.texts = items.map((_, i) => pixelText(scene, x, y + i * ROW_H, ''));
    this.cursor = pixelText(scene, x - 20, y, '*', 'gold');
    this.refresh();

    // Listeners on the scene's keyboard are removed automatically when the scene shuts down.
    scene.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      if (['ArrowUp', 'KeyW'].includes(e.code)) this.move(-1);
      else if (['ArrowDown', 'KeyS'].includes(e.code)) this.move(1);
      else if (['Enter', 'Space', 'KeyJ'].includes(e.code)) {
        const { action } = this.items[this.index];
        action();
        sfx.menuSelect(); // after the action, so turning sound on is audible and turning it off is silent
        this.refresh();
      } else if (e.code === 'Escape' && onBack) onBack();
    });
  }

  /** Every created object, so callers can set depth/scrollFactor on all of them. */
  get objects(): Phaser.GameObjects.BitmapText[] {
    return [...this.texts, this.cursor];
  }

  private move(dir: number): void {
    sfx.menuMove();
    this.index = (this.index + dir + this.items.length) % this.items.length;
    this.refresh();
  }

  private refresh(): void {
    this.items.forEach((item, i) => {
      const t = this.texts[i];
      if (!t.active) return; // scene may be shutting down after an action
      t.setText(item.label().toUpperCase());
      setTextColor(t, i === this.index ? 'gold' : 'moon');
    });
    if (this.cursor.active) this.cursor.setPosition(this.x - 20, this.y + this.index * ROW_H);
  }
}
