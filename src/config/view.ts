import Phaser from 'phaser';
import { SpeedGuard } from './speedGuard';

// The game is laid out in a 960 x 540 "view", and all other code can think in those units.
// Two numbers turn them into pixels:
//   RES           how many times larger the art is painted (see art/paint.ts). Fixed.
//   pixels.scale  how many real screen pixels one unit covers right now. It follows the window,
//                 so nothing is stretched after it's drawn, and text is repainted to match it.
export const VIEW = { w: 960, h: 540 } as const;
export const RES = 2;
export const pixels: { scale: number } = { scale: RES };

/**
 * The biggest 16:9 picture that fits in a window. Everything is in REAL pixels, and whole
 * ones, because a picture that starts halfway into a pixel gets smeared over two.
 */
export function fitPicture(windowW: number, windowH: number, pixelRatio: number, maxWidth: number) {
  const roomW = Math.max(1, Math.round(windowW * pixelRatio));
  const roomH = Math.max(1, Math.round(windowH * pixelRatio));
  const shape = VIEW.w / VIEW.h;
  const w = Math.max(1, Math.floor(Math.min(roomW, roomH * shape)));
  const h = Math.max(1, Math.round(w / shape));
  const canvasW = Math.min(w, maxWidth);
  return {
    left: Math.floor((roomW - w) / 2),
    top: Math.max(0, Math.floor((roomH - h) / 2)),
    w,
    h,
    canvasW,
    canvasH: canvasW === w ? h : Math.round(canvasW / shape),
    scale: canvasW / VIEW.w,
  };
}

const guard = new SpeedGuard();
const measureWindow = () => fitPicture(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1, guard.maxWidth);

/** The canvas size to start with. */
export function firstCanvasSize(): { width: number; height: number } {
  const { canvasW, canvasH, scale } = measureWindow();
  pixels.scale = scale;
  return { width: canvasW, height: canvasH };
}

const RESCALED = 'rescaled';

/** Keep the canvas matched to the window's real pixels, also when it moves to another screen. */
export function followWindow(game: Phaser.Game): void {
  const update = () => {
    const { canvasW, canvasH, w, h, left, top, scale } = measureWindow();
    const ratio = window.devicePixelRatio || 1;
    pixels.scale = scale;
    if (game.canvas.width !== canvasW || game.canvas.height !== canvasH) game.scale.resize(canvasW, canvasH);
    Object.assign(game.canvas.style, { position: 'absolute', left: `${left / ratio}px`, top: `${top / ratio}px`, width: `${w / ratio}px`, height: `${h / ratio}px` });
    game.events.emit(RESCALED);
  };
  const watchPixelRatio = () =>
    window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener('change', () => (update(), watchPixelRatio()), { once: true });
  window.addEventListener('resize', update);
  watchPixelRatio();
  game.events.on(Phaser.Core.Events.POST_RENDER, () => guard.add(game.loop.rawDelta, game.canvas.width) && update());
  update();
}

/** Be told when `pixels.scale` has changed, for as long as this scene runs. */
export function onRescale(scene: Phaser.Scene, listener: () => void): void {
  scene.game.events.on(RESCALED, listener);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.game.events.off(RESCALED, listener));
}

/** Call first in every scene's create(): makes the camera work in view units. */
export function useView(scene: Phaser.Scene): Phaser.Cameras.Scene2D.Camera {
  const camera = scene.cameras.main;
  let scale = pixels.scale;
  onRescale(scene, () => {
    if (scale === pixels.scale) return;
    scale = pixels.scale;
    camera.setZoom(scale);
    for (const o of scene.children.list) (o as { sharpen?: () => void }).sharpen?.(); // see ui/text.ts
  });
  // Zooming from the top-left corner keeps (0, 0) in the corner for HUD and menus.
  return camera.setOrigin(0, 0).setZoom(scale);
}
