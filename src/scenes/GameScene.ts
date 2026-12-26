import Phaser from 'phaser';

// A Scene is one "screen" of the game with its own objects and update loop.
// Step 0: just prove Phaser + physics are running.
export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game'); // the key other scenes use to start this one
  }

  create(): void {
    const { width, height } = this.scale;

    // Ground: a static (immovable) physics rectangle.
    const ground = this.add.rectangle(width / 2, height - 20, width, 40, 0x3a3a48);
    this.physics.add.existing(ground, true); // true = static body

    // A falling box to prove gravity + collision work.
    const box = this.add.rectangle(width / 2, 100, 32, 48, 0xd94040);
    this.physics.add.existing(box);
    this.physics.add.collider(box, ground);

    this.add
      .text(width / 2, 60, 'Step 0: setup works', { fontSize: '28px', color: '#ffffff' })
      .setOrigin(0.5);
  }
}
