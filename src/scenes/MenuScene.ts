import Phaser from 'phaser';
import { playPose } from '../art/ronin';
import { fit } from '../art/paint';
import { useView, VIEW } from '../config/view';
import { MenuList } from '../ui/MenuList';
import { raceServerUrl } from '../net/serverUrl';
import { panel } from '../ui/panel';
import { text } from '../ui/text';
import { settings } from '../util/settings';
import { formatTime, loadBest } from '../util/time';
import { Background } from '../world/Background';

export class MenuScene extends Phaser.Scene {
  private background!: Background;

  constructor() {
    super('Menu');
  }

  create(): void {
    const { w: W, h: H } = VIEW;
    useView(this);
    const cx = W / 2;
    this.background = new Background(this); // static: the moonlit field

    text(this, cx, 34, 'Ronin Climb', 'moon', 'title').setOrigin(0.5, 0);
    text(this, cx, 100, 'Cut through the oni. Reach the shrine.', 'moon').setOrigin(0.5, 0);
    playPose(fit(this.add.sprite(cx, 176, 'ronin-idle-0')), 'idle');

    // Controls card
    const cw = 420;
    const ch = 118;
    const cxL = cx - cw / 2;
    const cy = 216;
    panel(this, cxL, cy, cw, ch);
    const rows: [string, string][] = [
      ['Move', '← →  or  A D'],
      ['Jump', 'Space, W or ↑   (hold to go higher)'],
      ['Slash', 'J or X'],
      ['Pause', 'Esc        Restart   R'],
    ];
    rows.forEach(([k, v], i) => {
      text(this, cxL + 20, cy + 8 + i * 25, k, 'gold');
      text(this, cxL + 104, cy + 8 + i * 25, v);
    });

    // Options, on a panel of their own so the trees don't show through the words
    panel(this, cxL, 341, cw, raceServerUrl() ? 134 : 112);
    new MenuList(this, cx - 44, 348, [
      { label: () => 'Start', action: () => this.scene.start('Game', {}) },
      ...(raceServerUrl() ? [{ label: () => 'Race a friend', action: () => this.scene.start('Lobby', {}) }] : []),
      { label: () => `Ghost: ${settings.ghost ? 'on' : 'off'}`, action: () => settings.toggle('ghost') },
      { label: () => `Sound: ${settings.sound ? 'on' : 'off'}`, action: () => settings.toggle('sound') },
      { label: () => `Shake: ${settings.shake ? 'on' : 'off'}`, action: () => settings.toggle('shake') },
    ]);

    const best = loadBest();
    if (best !== null) text(this, cx, H - 64, `Best ${formatTime(best)}`, 'gold').setOrigin(0.5, 0);
    text(this, cx, H - 36, 'Up/Down to choose, Enter to select', 'moon').setOrigin(0.5, 0);
  }

  update(_time: number, delta: number): void {
    this.background.update(delta); // clouds drift
  }
}
