import Phaser from 'phaser';
import { TUNING } from '../config/tuning';
import type { Controls } from '../input/controls';

// The player is a physics sprite. All movement is done by setting velocity
// ourselves each frame; Arcade physics then moves the body and resolves collisions.
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  facing: 1 | -1 = 1;

  private coyoteMs = 0; // counts down after leaving the ground
  private bufferMs = 0; // counts down after pressing jump

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'ronin');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    // Hitbox narrower than the hat, so brushing a ledge with your hat doesn't stop you.
    this.body.setSize(14, 36).setOffset(7, 4);
    this.body.setMaxVelocity(10000, TUNING.maxFallSpeed);
    this.body.setCollideWorldBounds(true);
  }

  get onGround(): boolean {
    return this.body.blocked.down || this.body.touching.down;
  }

  update(controls: Controls, deltaMs: number): void {
    const dt = deltaMs / 1000;
    const body = this.body;

    // --- Timers: coyote time and jump buffer ---
    this.coyoteMs = this.onGround ? TUNING.coyoteTimeMs : this.coyoteMs - deltaMs;
    this.bufferMs = controls.jumpPressed ? TUNING.jumpBufferMs : this.bufferMs - deltaMs;

    // --- Horizontal: accelerate toward a target speed instead of snapping to it ---
    const dir = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
    if (dir !== 0) this.facing = dir as 1 | -1;
    const accel = this.onGround ? (dir !== 0 ? TUNING.groundAccel : TUNING.groundDecel) : TUNING.airAccel;
    body.velocity.x = approach(body.velocity.x, dir * TUNING.runSpeed, accel * dt);
    this.setFlipX(this.facing === -1);

    // --- Jump: needs a recent press (buffer) AND recent ground contact (coyote) ---
    if (this.bufferMs > 0 && this.coyoteMs > 0) {
      body.velocity.y = -TUNING.jumpVelocity;
      this.bufferMs = 0;
      this.coyoteMs = 0;
      this.jumpCutDone = false;
    }

    // --- Variable jump height: letting go while rising cuts the jump short ---
    if (!controls.jumpHeld && body.velocity.y < 0 && !this.jumpCutDone) {
      body.velocity.y *= TUNING.jumpCutMultiplier;
      this.jumpCutDone = true;
    }
  }

  private jumpCutDone = true;
}

/** Move `value` toward `target` by at most `step`, without overshooting. */
function approach(value: number, target: number, step: number): number {
  return value < target ? Math.min(value + step, target) : Math.max(value - step, target);
}
