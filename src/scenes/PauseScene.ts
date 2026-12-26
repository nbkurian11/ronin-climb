import Phaser from 'phaser';
import { PALETTE } from '../config/palette';
import { pixelText } from '../ui/font';
import { MenuList } from '../ui/MenuList';
import { panel } from '../ui/panel';
import { settings } from '../util/settings';

// Runs ON TOP of the paused Game scene (scene.launch), so the level stays visible behind it.
// While Game is paused its update() doesn't run, so the timer stops too.
export class PauseScene extends Phaser.Scene {
  constructor() {
    super('Pause');
  }

  create(): void {
    const { width: W, height: H } = this.scale;
    this.add.rectangle(W / 2, H / 2, W, H, PALETTE.ink, 0.55); // dim the game
    const w = 300;
    const h = 252;
    panel(this, (W - w) / 2, (H - h) / 2, w, h, 0.92);
    pixelText(this, W / 2, (H - h) / 2 + 22, 'PAUSED', 'gold', 3).setOrigin(0.5, 0);

    const resume = () => {
      this.scene.resume('Game');
      this.scene.stop();
    };
    new MenuList(
      this,
      W / 2 - 64,
      (H - h) / 2 + 100,
      [
        { label: () => 'Resume', action: resume },
        { label: () => 'Restart', action: () => this.scene.start('Game') }, // restarts Game, stops Pause
        { label: () => `Sound: ${settings.sound ? 'on' : 'off'}`, action: () => settings.toggle('sound') },
        { label: () => `Shake: ${settings.shake ? 'on' : 'off'}`, action: () => settings.toggle('shake') },
        {
          label: () => 'Menu',
          action: () => {
            this.scene.stop('Game');
            this.scene.start('Menu');
          },
        },
      ],
      resume, // Esc also resumes
    );
  }
}
