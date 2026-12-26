import Phaser from 'phaser';
import { formatTime, loadBest } from '../util/time';

export class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    const cx = this.scale.width / 2;

    this.add.circle(760, 110, 46, 0xf2e6c4);
    this.add.text(cx, 130, 'RONIN CLIMB', { fontSize: '64px', color: '#f3ead3', fontStyle: 'bold' }).setOrigin(0.5);
    this.add.text(cx, 190, 'Cut through the oni. Reach the shrine.', { fontSize: '20px', color: '#b9b4a6' }).setOrigin(0.5);
    this.add.image(cx, 270, 'ronin').setScale(2);

    const controls = [
      'Move      ←  →   or   A  D',
      'Jump      Space / W / ↑   (hold to jump higher)',
      'Slash     J  or  X',
      'Restart   R          Menu   Esc',
    ];
    this.add
      .text(cx, 370, controls.join('\n'), { fontSize: '18px', color: '#d8d4c8', fontFamily: 'monospace', lineSpacing: 8 })
      .setOrigin(0.5);

    const best = loadBest();
    if (best !== null) {
      this.add.text(cx, 448, `Best  ${formatTime(best)}`, { fontSize: '20px', color: '#ffcc55' }).setOrigin(0.5);
    }

    const prompt = this.add.text(cx, 495, 'Press ENTER or SPACE to start', { fontSize: '24px', color: '#ffffff' }).setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.3, duration: 700, yoyo: true, repeat: -1 });

    const start = () => this.scene.start('Game');
    this.input.keyboard!.once('keydown-ENTER', start);
    this.input.keyboard!.once('keydown-SPACE', start);
  }
}
