# Ronin Climb

A small pixel-art platformer. Cut through the oni, dodge the spikes, and climb to the shrine as fast as you can.

**Play it: https://nbkurian11.github.io/ronin-climb/** (needs a keyboard)

![The ronin slashing a katana, with spikes behind and an oni ahead](docs/screenshot.png)

## Controls

| Action | Keys |
| --- | --- |
| Move | Left / Right arrows, or A / D |
| Jump | Space, W, or Up arrow (hold to jump higher) |
| Slash | J or X |
| Pause | Esc |
| Restart | R |
| Menus | Up / Down (or W / S) to choose, Enter to select |

Lanterns are checkpoints. The timer keeps running when you die, and your best time is saved in your browser.

## Run it on your computer

You need [Node.js](https://nodejs.org/) (the LTS version).

```sh
git clone https://github.com/nbkurian11/ronin-climb.git
cd ronin-climb
npm install
npm run dev
```

Then open the link it prints, which ends in `/ronin-climb/`.

To test the version that gets published, run `npm run build`, then `npm run preview`.

## Deployment

Every push to `main` builds the game and publishes it to GitHub Pages. See [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

Made with [Phaser](https://phaser.io/), TypeScript, and [Vite](https://vite.dev/).
