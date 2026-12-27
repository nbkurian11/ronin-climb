import { defineConfig, type Plugin } from 'vite';
import { css, type ColorName } from './src/config/palette';

/** Lets index.html use the palette: %ink% becomes that colour. */
const paletteInHtml: Plugin = {
  name: 'palette-in-html',
  transformIndexHtml: (html) => html.replace(/%(\w+)%/g, (_, name) => css(name as ColorName)),
};

export default defineConfig({
  // GitHub Pages serves the game from https://nbkurian11.github.io/ronin-climb/,
  // so this must match the repo name. Change it if the repo is ever renamed.
  base: '/ronin-climb/',
  plugins: [paletteInHtml],
  build: {
    // Phaser alone is ~1.5 MB minified; that's expected, so don't warn about it.
    chunkSizeWarningLimit: 2000,
  },
});
