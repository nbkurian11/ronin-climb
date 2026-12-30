// Every number that controls how the game FEELS lives here.
// Change a value, save, and Vite reloads the game instantly.
// Units: pixels, pixels per second, pixels per second², milliseconds.

export const TUNING = {
  // World
  gravity: 1800, // downward pull. Higher = snappier, heavier jumps.

  // Running
  runSpeed: 320, // top horizontal speed
  groundAccel: 3000, // how fast you reach top speed on the ground
  groundDecel: 3500, // how fast you stop when you let go
  airAccel: 2000, // steering strength while airborne

  // Jumping
  // Max jump height ≈ jumpVelocity² / (2 * gravity) = 642.5² / 3600 ≈ 115px ≈ 3.6 tiles.
  // The level assumes you can rise 3 tiles, so keep this above ~100px.
  // It was 650 with 60 physics steps a second. With 120, this value traces exactly the same jump.
  jumpVelocity: 642.5, // initial upward speed when you press jump
  jumpCutMultiplier: 0.45, // releasing jump early multiplies upward speed by this
  maxFallSpeed: 900, // terminal velocity
  coyoteTimeMs: 90, // grace period to jump after walking off a ledge
  jumpBufferMs: 110, // pressing jump this early before landing still counts

  // Sword
  slashActiveMs: 120, // how long the blade can hit things after you press slash
  slashCooldownMs: 260, // minimum time between slashes (includes the active time)
  slashReach: 52, // how far in front of you the blade hits
  slashHeight: 48, // how tall the blade's hit area is

  // Feedback (these change how it looks, not how it plays, except hitStopMs)
  slashPoseMs: 180, // how long the swing animation shows
  hardLandingSpeed: 380, // falling faster than this makes dust and a crouch
  landPoseMs: 90, // how long the crouch shows (running cancels it)
  hitStopMs: 45, // the action freezes this long when you cut an oni

  // Enemies and death
  oniSpeed: 90, // patrol speed of the oni
  respawnDelayMs: 450, // pause between dying and reappearing at the checkpoint

  // Camera
  cameraLookUp: 40, // show this much more of what's above you, since you're climbing
  cameraLerp: 0.15, // 0..1, how quickly the camera catches up (1 = locked on)
} as const;
