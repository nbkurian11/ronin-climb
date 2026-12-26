// Every number that controls how the game FEELS lives here.
// Change a value, save, and Vite reloads the game instantly.
// Units: pixels, pixels per second, pixels per second², milliseconds.

export const TUNING = {
  // World
  gravity: 1800, // downward pull. Higher = snappier, heavier jumps.

  // Running (used in Step 1)
  runSpeed: 320, // top horizontal speed
  groundAccel: 3000, // how fast you reach top speed on the ground
  groundDecel: 3500, // how fast you stop when you let go
  airAccel: 2000, // steering strength while airborne

  // Jumping (used in Step 1)
  jumpVelocity: 650, // initial upward speed when you press jump
  jumpCutMultiplier: 0.45, // releasing jump early multiplies upward speed by this
  maxFallSpeed: 900, // terminal velocity
  coyoteTimeMs: 90, // grace period to jump after walking off a ledge
  jumpBufferMs: 110, // pressing jump this early before landing still counts
} as const;
