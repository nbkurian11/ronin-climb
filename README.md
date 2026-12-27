# Ronin Climb

A small platformer. Cut through the oni, dodge the spikes, and climb to the shrine as fast as you can.

**Play it: https://nbkurian11.github.io/ronin-climb/** (needs a keyboard)

![The ronin slashing at an oni in a golden autumn field, with a waterfall behind](docs/screenshot.png)

## Controls

| Action | Keys |
| --- | --- |
| Move | Left / Right arrows, or A / D |
| Jump | Space, W, or Up arrow (hold to jump higher) |
| Slash | J or X |
| Pause | Esc |
| Restart | R |
| Menus | Up / Down (or W / S) to choose, Enter to select |

Lanterns are checkpoints. The timer keeps running when you die, some routes are faster but riskier, and your best time is saved in your browser. Your best run is saved too, and comes back as a ghost to race against.

## How it's built

I built this game with [Claude Code](https://claude.com/claude-code).

[docs/HOW_IT_WORKS.md](docs/HOW_IT_WORKS.md) explains the main decisions and the reasons for them.

## Run it on your computer

You need [Node.js](https://nodejs.org/) (the LTS version).

```sh
git clone https://github.com/nbkurian11/ronin-climb.git
cd ronin-climb
npm install
npm run dev
```

Then open the link it prints, which ends in `/ronin-climb/`.

To test the version that gets published, run `npm run build`, then `npm run preview`. To run the tests, use `npm test`.

## Deployment

Every push runs the tests and the build. If they pass on `main`, the game is published to GitHub Pages. See [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml).

Made with [Phaser](https://phaser.io/), TypeScript, and [Vite](https://vite.dev/).

## Credits

All art and sounds are made in code. The fonts are [Zen Antique](https://fonts.google.com/specimen/Zen+Antique) and [Zen Kaku Gothic New](https://fonts.google.com/specimen/Zen+Kaku+Gothic+New), used under the SIL Open Font License 1.1.
