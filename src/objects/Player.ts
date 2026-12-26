import Phaser from 'phaser';
import { TUNING } from '../config/tuning';
import type { Controls } from '../input/controls';

// The player is a physics sprite. All movement is done by setting velocity
// ourselves each frame; Arcade physics then moves the body and resolves collisions.
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  facing: 1 | -1 = 1;
  dead = false;

  private coyoteMs = 0; // counts down after leaving the ground
  private bufferMs = 0; // counts down after pressing jump
  private jumpCutDone = true;
  private slashActiveMs = 0; // > 0 while the blade can hit
  private slashCooldownMs = 0; // > 0 while you can't slash again
  private slashFx: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'ronin');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    // Hitbox narrower than the hat, so brushing a ledge with your hat doesn't stop you.
    // The sprite is 50 wide (room for the katana). Offset 18 puts the 14-wide box on
    // art columns 9-15, exactly over the body, centred on the sprite so it mirrors cleanly.
    this.body.setSize(14, 36).setOffset(18, 4);
    this.body.setMaxVelocity(10000, TUNING.maxFallSpeed);
    this.body.setCollideWorldBounds(true);
    this.slashFx = scene.add.image(x, y, 'slash').setVisible(false).setDepth(5);
  }

  get onGround(): boolean {
    return this.body.blocked.down || this.body.touching.down;
  }

  get isSlashing(): boolean {
    return this.slashActiveMs > 0;
  }

  /** The area in front of the ronin that the blade hits this frame. */
  get slashHitbox(): Phaser.Geom.Rectangle {
    const w = TUNING.slashReach;
    const h = TUNING.slashHeight;
    const left = this.facing === 1 ? this.x + 4 : this.x - 4 - w;
    return new Phaser.Geom.Rectangle(left, this.y - h / 2, w, h);
  }

  update(controls: Controls, deltaMs: number): void {
    if (this.dead) return;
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

    // --- Sword: never touches velocity, so slashing never slows you down ---
    this.slashActiveMs -= deltaMs;
    this.slashCooldownMs -= deltaMs;
    if (controls.slashPressed && this.slashCooldownMs <= 0) {
      this.slashActiveMs = TUNING.slashActiveMs;
      this.slashCooldownMs = TUNING.slashCooldownMs;
      this.slashFx.setVisible(true).setAlpha(1).setFlipX(this.facing === -1);
      this.scene.tweens.add({ targets: this.slashFx, alpha: 0, duration: TUNING.slashActiveMs + 60 });
    }
    const hb = this.slashHitbox;
    this.slashFx.setPosition(hb.centerX, hb.centerY);

    this.animate(dir);
  }

  /**
   * Pick the animation for the current state. This only changes the PICTURE:
   * every frame is the same size and the physics body is never touched here.
   */
  private animate(dir: number): void {
    const speed = Math.abs(this.body.velocity.x);
    if (this.onGround && dir !== 0 && speed > 10) {
      this.anims.play('ronin-run', true); // true = don't restart if already playing
      // Legs move slower while you're still speeding up, so feet don't look like they slide.
      this.anims.timeScale = Phaser.Math.Clamp(speed / TUNING.runSpeed, 0.5, 1);
    } else {
      this.showIdle();
    }
  }

  private showIdle(): void {
    this.anims.stop();
    if (this.texture.key !== 'ronin') this.setTexture('ronin');
  }

  die(): void {
    this.dead = true;
    this.body.stop();
    this.body.enable = false;
    this.slashFx.setVisible(false);
    this.showIdle();
    this.setTint(0xff4444);
    this.scene.tweens.add({ targets: this, alpha: 0, duration: TUNING.respawnDelayMs * 0.8 });
  }

  respawn(x: number, y: number): void {
    this.body.enable = true;
    this.body.reset(x, y); // teleports and zeroes velocity
    this.clearTint().setAlpha(1);
    this.dead = false;
    this.coyoteMs = this.bufferMs = this.slashActiveMs = this.slashCooldownMs = 0;
  }
}

/** Move `value` toward `target` by at most `step`, without overshooting. */
function approach(value: number, target: number, step: number): number {
  return value < target ? Math.min(value + step, target) : Math.max(value - step, target);
}
