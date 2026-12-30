import { afterEach, beforeEach, expect, it, vi } from 'vitest';

// Dying fades the ronin out, and respawning brings him back. After some slow frames the respawn
// used to come before the fade had ended, which left him invisible. This runs the game's own
// dying and respawning code on Phaser's real timer, tweens and frame smoothing. Only the parts
// that need a browser (drawing and sound) are stand-ins.

vi.mock('../src/audio/sfx', () => ({ sfx: { die: () => {} } }));
vi.mock('phaser', () => {
  /** Accepts any chained call, such as setTint().setAlpha(), and remembers alpha. */
  class Sprite {
    alpha = 1;
    body = { enable: true, stop() {}, reset() {}, setSize: () => ({ setOffset() {} }), setMaxVelocity() {}, setCollideWorldBounds() {} };
    anims = { play() {}, timeScale: 1 };
    constructor(
      public scene: unknown,
      public x = 0,
      public y = 0,
    ) {}
    setAlpha(a: number) {
      this.alpha = a;
      return this;
    }
    destroy() {}
  }
  for (const name of ['setTint', 'clearTint', 'setVisible', 'setDepth', 'setScale', 'setTexture', 'setFlipX', 'play', 'stop', 'setOrigin'])
    Object.assign(Sprite.prototype, { [name](this: unknown) { return this; } });
  class Scene {}
  const Input = { Keyboard: { KeyCodes: {} } };
  return { default: { Scene, Input, GameObjects: { Sprite, Text: Sprite }, Physics: { Arcade: { Sprite } } } };
});

const { default: Phaser } = await import('phaser');
const { GameScene } = await import('../src/scenes/GameScene');
const { Player } = await import('../src/objects/Player');
const { TUNING } = await import('../src/config/tuning');

const load = async (part: string) => (await vi.importActual<{ default: any }>(`../node_modules/phaser/src/${part}.js`)).default;
const Clock = await load('time/Clock');
const TweenManager = await load('tweens/TweenManager');
const TimeStep = await load('core/TimeStep');
const EventEmitter = await load('events/EventEmitter');

const FAST = 1000 / 60;

beforeEach(() => void vi.useFakeTimers({ now: 1_000_000 }));
afterEach(() => void vi.useRealTimers());

function startGame() {
  const events = new EventEmitter();
  // Just enough of a scene for killPlayer(), which is GameScene's own.
  const scene: any = Object.create(GameScene.prototype);
  scene.sys = { events, settings: {}, game: { loop: { time: 0 } } };
  scene.add = { existing() {}, image: () => new Phaser.GameObjects.Sprite(scene, 0, 0, '') };
  scene.physics = { add: { existing() {} } };
  scene.hud = { setDeaths() {} };
  scene.shake = () => {};
  scene.deaths = 0;
  scene.respawnPoint = { x: 80, y: 2760 };
  scene.time = new Clock(scene);
  scene.tweens = new TweenManager(scene);
  events.emit('boot');
  events.emit('start');
  scene.player = new Player(scene, 80, 2760);

  const smoothing = new TimeStep({ events: new EventEmitter() }, {});
  smoothing.deltaHistory = Array(smoothing.deltaSmoothingMax).fill(FAST); // a game running normally
  smoothing._coolDown = 0;
  smoothing.inFocus = true;
  let now = 0;
  /** One frame that really takes `ms`. Phaser's timer is told the smoothed time, as in the game. */
  const frame = (ms: number) => {
    vi.advanceTimersByTime(ms);
    now += ms;
    const delta = smoothing.smoothDelta(ms);
    scene.time.preUpdate(now, delta);
    scene.time.update(now, delta);
    scene.tweens.update();
  };
  return { scene, player: scene.player as InstanceType<typeof Player>, frame };
}

it.each([FAST, 40, 80, 120, 160])('comes back on time and visible after frames of %i ms', (slow) => {
  const { scene, player, frame } = startGame();
  for (let i = 0; i < 14; i++) frame(slow);

  scene.killPlayer();
  expect(player.dead).toBe(true);
  let waited = 0;
  while (player.dead && waited < 2000) {
    frame(FAST);
    waited += FAST;
  }
  for (let i = 0; i < 60; i++) frame(FAST); // give a leftover fade time to do its damage

  expect(player.dead).toBe(false);
  expect(player.alpha).toBe(1);
  expect(waited).toBeGreaterThan(TUNING.respawnDelayMs - 2 * FAST);
  expect(waited).toBeLessThan(TUNING.respawnDelayMs + 3 * FAST);
});
