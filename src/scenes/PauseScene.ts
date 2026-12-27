import Phaser from 'phaser';
import { PALETTE } from '../config/palette';
import { useView, VIEW } from '../config/view';
import { MenuList } from '../ui/MenuList';
import { panel } from '../ui/panel';
import { text } from '../ui/text';
import type { RaceMode } from './raceMode';
import { settings } from '../util/settings';

// Runs ON TOP of the paused Game scene (scene.launch), so the level stays visible behind it.
// While Game is paused its update() doesn't run, so the timer stops too.
export class PauseScene extends Phaser.Scene {
  constructor() {
    super('Pause');
  }

  /** In a race this is only a menu on top: the race keeps going behind it. */
  create({ race }: { race?: RaceMode }): void {
    const { w: W, h: H } = VIEW;
    useView(this);
    this.add.rectangle(W / 2, H / 2, W, H, PALETTE.ink, 0.55); // dim the game
    const w = 300;
    const h = 252;
    panel(this, (W - w) / 2, (H - h) / 2, w, h, 0.92);
    text(this, W / 2, (H - h) / 2 + 12, race ? 'Still racing!' : 'Paused', 'gold', 'title').setOrigin(0.5, 0);

    const resume = () => {
      if (!race) this.scene.resume('Game');
      this.scene.stop();
    };
    const leave = () => {
      if (race) race.leave();
      else {
        this.scene.stop('Game');
        this.scene.start('Menu');
      }
      this.scene.stop();
    };
    new MenuList(
      this,
      W / 2 - 64,
      (H - h) / 2 + 92,
      [
        { label: () => (race ? 'Back to the race' : 'Resume'), action: resume },
        // Starting Game again also stops Pause. The {} matters: see GameData.
        ...(race ? [] : [{ label: () => 'Restart', action: () => this.scene.start('Game', {}) }]),
        { label: () => `Sound: ${settings.sound ? 'on' : 'off'}`, action: () => settings.toggle('sound') },
        { label: () => `Shake: ${settings.shake ? 'on' : 'off'}`, action: () => settings.toggle('shake') },
        { label: () => (race ? 'Leave the race' : 'Menu'), action: leave },
      ],
      resume, // Esc also resumes
    );
  }
}
