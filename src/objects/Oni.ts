import Phaser from 'phaser';
import { ONI_BODY } from '../art/oni';
import { fit } from '../art/paint';
import { PALETTE } from '../config/palette';
import { RES } from '../config/view';
import { TUNING } from '../config/tuning';

// An oni walks back and forth between minX and maxX (worked out from the level grid).
// It ignores gravity, so it can't fall off its ledge. Touching it kills you; slash it first.
export class Oni extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  alive = true;

  constructor(scene: Phaser.Scene, x: number, y: number, private minX: number, private maxX: number) {
    super(scene, x, y, 'oni-0');
    fit(this);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.body.setAllowGravity(false).setImmovable(true);
    this.body.setSize(ONI_BODY.w * RES, ONI_BODY.h * RES).setOffset(ONI_BODY.x * RES, ONI_BODY.y * RES);
    this.setVelocityX(TUNING.oniSpeed);
    this.anims.play('oni-walk');
  }

  /** What the sword has to touch: a little bigger than the body, so close cuts count. */
  get cutArea(): Phaser.Geom.Rectangle {
    return new Phaser.Geom.Rectangle(this.x - 14, this.y - 14, 28, 28);
  }

  update(): void {
    if (!this.alive) return;
    if (this.x <= this.minX) this.setVelocityX(TUNING.oniSpeed);
    else if (this.x >= this.maxX) this.setVelocityX(-TUNING.oniSpeed);
    this.setFlipX(this.body.velocity.x < 0);
  }

  /** Cut down. `dir` is the way the sword was swung: 1 = right, -1 = left. */
  slay(dir: 1 | -1): void {
    this.alive = false;
    this.body.enable = false; // stops moving and stops colliding immediately
    this.anims.play('oni-hurt');
    const sparks = this.scene.add.particles(this.x, this.y, 'spark', {
      speed: { min: 80, max: 260 },
      lifespan: 400,
      scale: { start: 1.5, end: 0 },
      tint: [PALETTE.red, PALETTE.gold],
      emitting: false,
    });
    sparks.explode(16);
    // Knocked back in an arc: sideways at a steady pace, up and then down.
    const { tweens } = this.scene;
    tweens.add({ targets: this, x: this.x + dir * 58, angle: dir * 110, duration: 420 });
    tweens.add({ targets: this, y: this.y - 24, duration: 190, ease: 'Quad.out', yoyo: true });
    tweens.add({ targets: this, alpha: 0, delay: 220, duration: 200, onComplete: () => this.destroy() });
    this.scene.time.delayedCall(600, () => sparks.destroy());
  }
}
