import Phaser from 'phaser';

type Key = Phaser.Input.Keyboard.Key;
const K = Phaser.Input.Keyboard.KeyCodes;

// Wraps the keyboard so the rest of the game asks "is LEFT held?" instead of
// caring which physical keys map to it. Each action can have several keys.
export class Controls {
  /** False while a menu is open over a race that keeps running. */
  enabled = true;
  private leftKeys: Key[];
  private rightKeys: Key[];
  private jumpKeys: Key[];
  private slashKeys: Key[];

  constructor(scene: Phaser.Scene) {
    const kb = scene.input.keyboard!;
    const keys = (...codes: number[]) => codes.map((c) => kb.addKey(c));
    this.leftKeys = keys(K.LEFT, K.A);
    this.rightKeys = keys(K.RIGHT, K.D);
    this.jumpKeys = keys(K.SPACE, K.W, K.UP);
    this.slashKeys = keys(K.J, K.X);
  }

  get left() { return this.enabled && held(this.leftKeys); }
  get right() { return this.enabled && held(this.rightKeys); }
  get jumpHeld() { return this.enabled && held(this.jumpKeys); }
  /** True only on the single frame the key went down. */
  get jumpPressed() { return pressed(this.jumpKeys) && this.enabled; }
  get slashPressed() { return pressed(this.slashKeys) && this.enabled; }
}

const held = (keys: Key[]) => keys.some((k) => k.isDown);
// map() first (not some()) so every key's "just down" flag gets consumed this frame.
const pressed = (keys: Key[]) => keys.map((k) => Phaser.Input.Keyboard.JustDown(k)).some(Boolean);
