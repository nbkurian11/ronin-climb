import Phaser from 'phaser';
import { playPose } from '../art/ronin';
import { pixelText } from '../ui/font';
import { MenuList } from '../ui/MenuList';
import { panel } from '../ui/panel';
import { settings } from '../util/settings';
import { formatTime, loadBest } from '../util/time';
import { Background } from '../world/Background';

export class MenuScene extends Phaser.Scene {
  private background!: Background;

  constructor() {
    super('Menu');
  }

  create(): void {
    const { width: W, height: H } = this.scale;
    const cx = W / 2;
    this.background = new Background(this); // static: the moonlit field

    pixelText(this, cx, 56, 'RONIN CLIMB', 'moon', 3).setOrigin(0.5, 0);
    pixelText(this, cx, 116, 'Cut through the oni. Reach the shrine.', 'stoneLight').setOrigin(0.5, 0);
    playPose(this.add.sprite(cx, 176, 'ronin'), 'idle');

    // Controls card
    const cw = 420;
    const ch = 118;
    const cxL = cx - cw / 2;
    const cy = 216;
    panel(this, cxL, cy, cw, ch);
    const rows: [string, string][] = [
      ['Move', '< > or A D'],
      ['Jump', 'Space W |  hold: higher'],
      ['Slash', 'J or X'],
      ['Pause', 'Esc        Restart  R'],
    ];
    rows.forEach(([k, v], i) => {
      pixelText(this, cxL + 20, cy + 16 + i * 24, k, 'gold');
      pixelText(this, cxL + 104, cy + 16 + i * 24, v);
    });

    // Options
    new MenuList(this, cx - 56, 360, [
      { label: () => 'Start', action: () => this.scene.start('Game') },
      { label: () => `Sound: ${settings.sound ? 'on' : 'off'}`, action: () => settings.toggle('sound') },
      { label: () => `Shake: ${settings.shake ? 'on' : 'off'}`, action: () => settings.toggle('shake') },
    ]);

    const best = loadBest();
    if (best !== null) pixelText(this, cx, H - 64, `Best ${formatTime(best)}`, 'gold').setOrigin(0.5, 0);
    pixelText(this, cx, H - 36, 'Up/Down to choose, Enter to select', 'stoneLight').setOrigin(0.5, 0);
  }

  update(_time: number, delta: number): void {
    this.background.update(delta); // clouds drift
  }
}
