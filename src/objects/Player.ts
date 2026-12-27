import Phaser from 'phaser';
import { fit } from '../art/paint';
import { playPose, RONIN_BODY } from '../art/ronin';
import { PALETTE } from '../config/palette';
import { RES } from '../config/view';
import { TUNING } from '../config/tuning';
import type { Pose } from '../../shared/snapshot';
import type { Controls } from '../input/controls';

/** Things the player announces with emit(). The scene decides which sounds and particles go with them. */
export const PLAYER_EVENT = { jump: 'ronin-jump', land: 'ronin-land', slash: 'ronin-slash' } as const;

// The player is a physics sprite. All movement is done by setting velocity
// ourselves each frame; Arcade physics then moves the body and resolves collisions.
export class Player extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.Body;
  facing: 1 | -1 = 1;
  dead = false;
  /** What he's doing right now. Recorded for the ghost, and sent to the other player online. */
  pose: Pose = 'idle';

  private coyoteMs = 0; // counts down after leaving the ground
  private bufferMs = 0; // counts down after pressing jump
  private jumpCutDone = true;
  private slashActiveMs = 0; // > 0 while the blade can hit
  private slashCooldownMs = 0; // > 0 while you can't slash again
  private slashPoseMs = 0; // > 0 while the swing animation plays (a little longer than the hit)
  private landMs = 0; // > 0 while crouching after a hard landing
  private wasOnGround = true;
  private fallSpeed = 0; // last frame's downward speed; landing resets the real one to 0
  private slashFx: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'ronin-idle-0');
    fit(this);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    // Hitbox narrower than the hat, so brushing a ledge with your hat doesn't stop you.
    // It's centred in the picture, so it stays put when he turns around.
    // Arcade physics wants texture pixels here, which are RES times bigger.
    this.body.setSize(RONIN_BODY.w * RES, RONIN_BODY.h * RES).setOffset(RONIN_BODY.x * RES, RONIN_BODY.y * RES);
    this.body.setMaxVelocity(10000, TUNING.maxFallSpeed);
    this.body.setCollideWorldBounds(true);
    this.slashFx = fit(scene.add.image(x, y, 'slash')).setVisible(false).setDepth(5);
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

    // --- Landing ---
    if (this.onGround && !this.wasOnGround && this.fallSpeed > TUNING.hardLandingSpeed) {
      this.landMs = TUNING.landPoseMs;
      this.emit(PLAYER_EVENT.land);
    }
    this.wasOnGround = this.onGround;
    this.fallSpeed = body.velocity.y;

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
      this.landMs = 0;
      this.emit(PLAYER_EVENT.jump);
    }

    // --- Variable jump height: letting go while rising cuts the jump short ---
    if (!controls.jumpHeld && body.velocity.y < 0 && !this.jumpCutDone) {
      body.velocity.y *= TUNING.jumpCutMultiplier;
      this.jumpCutDone = true;
    }

    // --- Sword: never touches velocity, so slashing never slows you down ---
    this.slashActiveMs -= deltaMs;
    this.slashCooldownMs -= deltaMs;
    this.slashPoseMs -= deltaMs;
    this.landMs -= deltaMs;
    if (controls.slashPressed && this.slashCooldownMs <= 0) {
      this.slashActiveMs = TUNING.slashActiveMs;
      this.slashCooldownMs = TUNING.slashCooldownMs;
      this.slashPoseMs = TUNING.slashPoseMs;
      this.emit(PLAYER_EVENT.slash);
      this.slashFx.setVisible(true).setAlpha(1).setFlipX(this.facing === -1);
      this.scene.tweens.add({ targets: this.slashFx, alpha: 0, duration: TUNING.slashActiveMs + 60 });
    }
    const hb = this.slashHitbox;
    this.slashFx.setPosition(hb.centerX, hb.centerY);

    this.animate(dir);
  }

  /**
   * Pick the pose for the current state, most important first. This only changes the
   * PICTURE: every frame is the same size and the physics body is never touched here.
   */
  private animate(dir: number): void {
    const speed = Math.abs(this.body.velocity.x);
    if (this.slashPoseMs > 0) this.setPose('slash');
    else if (!this.onGround) this.setPose(this.body.velocity.y < 0 ? 'jump' : 'fall');
    // Legs move slower while you're still speeding up, so feet don't look like they slide.
    else if (dir !== 0 && speed > 10) this.setPose('run', Phaser.Math.Clamp(speed / TUNING.runSpeed, 0.5, 1));
    else if (this.landMs > 0) this.setPose('land');
    else this.setPose('idle');
  }

  private setPose(pose: Pose, animSpeed = 1): void {
    this.pose = pose;
    playPose(this, pose, animSpeed);
  }

  /** Stop taking input and stand still (the win screen). Gravity still works, so he lands. */
  rest(): void {
    this.body.setVelocityX(0);
    this.slashFx.setVisible(false);
    this.setPose('idle');
  }

  die(): void {
    this.dead = true;
    this.body.stop();
    this.body.enable = false;
    this.slashFx.setVisible(false);
    this.setPose('dead');
    this.setTint(PALETTE.redLight);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      delay: TUNING.respawnDelayMs * 0.5,
      duration: TUNING.respawnDelayMs * 0.4,
    });
    const hat = fit(this.scene.add.image(this.x, this.y - 17, 'ronin-hat')).setDepth(this.depth);
    this.scene.tweens.add({
      targets: hat,
      y: hat.y - 46,
      x: hat.x - this.facing * 30,
      angle: -this.facing * 200,
      alpha: 0,
      ease: 'Quad.out',
      duration: 600,
      onComplete: () => hat.destroy(),
    });
  }

  respawn(x: number, y: number): void {
    this.body.enable = true;
    this.body.reset(x, y); // teleports and zeroes velocity
    this.scene.tweens.killTweensOf(this); // a fade still running would make him invisible
    this.clearTint().setAlpha(1);
    this.dead = false;
    this.coyoteMs = this.bufferMs = this.slashActiveMs = this.slashCooldownMs = 0;
    this.slashPoseMs = this.landMs = this.fallSpeed = 0;
    this.wasOnGround = true; // don't count the respawn as a landing
    this.setPose('idle');
  }
}

/** Move `value` toward `target` by at most `step`, without overshooting. */
function approach(value: number, target: number, step: number): number {
  return value < target ? Math.min(value + step, target) : Math.max(value - step, target);
}
