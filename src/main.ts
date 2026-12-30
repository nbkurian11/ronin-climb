import Phaser from 'phaser';
import { RES, VIEW } from './config/view';
import { PALETTE } from './config/palette';
import { TUNING } from './config/tuning';
import { BootScene, MAX_TEXTURES } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { LobbyScene } from './scenes/LobbyScene';
import { MenuScene } from './scenes/MenuScene';
import { PauseScene } from './scenes/PauseScene';
import { addDebugOverlay } from './ui/debugOverlay';
import { phoneNote } from './ui/phoneNote';
import { loadFonts } from './ui/text';

await phoneNote(); // on phones, wait here until the player says they have a keyboard
await loadFonts();

// The game config: canvas size, renderer, physics engine, and which scenes exist.
const game = new Phaser.Game({
  type: Phaser.AUTO, // WebGL if available, otherwise Canvas
  parent: 'game', // the <div id="game"> in index.html
  width: VIEW.w * RES,
  height: VIEW.h * RES,
  backgroundColor: PALETTE.ink,
  // The browser's own edge smoothing took a third of the drawing time. The art doesn't need it:
  // its soft edges are painted in.
  // Fewer pictures per draw also means fewer shaders to prepare (see BootScene).
  render: { antialiasGL: false, maxTextures: MAX_TEXTURES },
  // Use the real time each frame took. Phaser normally averages it over the last few frames,
  // which makes the game run at the wrong speed after a slow one.
  fps: { smoothStep: false },
  scale: {
    mode: Phaser.Scale.FIT, // scale to fit the window, keep aspect ratio
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade', // simple, fast box physics: perfect for platformers
    arcade: {
      gravity: { x: 0, y: TUNING.gravity },
      customUpdate: true, // GameScene runs physics itself, right after reading the keys
      fixedStep: false, // each call is exactly one of its steps
      debug: false, // set true to see hitboxes
    },
  },
  scene: [BootScene, MenuScene, LobbyScene, GameScene, PauseScene], // the first one listed starts automatically
});

addDebugOverlay(game); // F3

// Dev only: lets you poke the game from the browser console, e.g.
//   game.scene.getScene('Game').player.setPosition(500, 2700)
// Vite removes this block from production builds.
if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
