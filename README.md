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
| Show the frame rate | F3 |

Lanterns are checkpoints. The timer keeps running when you die, some routes are faster but riskier, and your best time is saved in your browser. Your best run is saved too, and comes back as a ghost to race against.

## Race a friend

Choose **Race a friend**, press C to copy the link, and send it to someone. When you've both pressed Enter, the race starts.

The race server is on a free plan and sleeps when nobody is racing, so the first connection can take about a minute. Single player never needs it.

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

## Test racing on your computer

This needs Node.js 22.18 or newer.

1. Run `npm run server` in one terminal and `npm run dev` in another.
2. Open the game, choose **Race a friend**, and press C to copy the link.
3. Open the link in a second browser window, next to the first one. Browsers pause windows and tabs you can't see.
4. Press Enter in both windows. Click a window to control its ronin.

To try a slow connection, also run `npm run lag -- 100`, and open the game with `?serverPort=8788` at the end of its address. For the second window, add `&serverPort=8788` to the race link.

## Measure how smooth it is

These open a separate test browser, which you install once with `npx playwright install chromium`.

- `npm run measure` plays for about a minute and shows frame rates and key delay. Add `-- --hz 144` for a faster screen, or `-- --slow 4` for a slower processor.
- `npm run play` has a robot climb the whole level on both routes, to check that every jump still works.

## Deployment

Every push runs the tests and the build. If they pass on `main`, the game is published to GitHub Pages. See [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). The race server runs on [Render](https://render.com/).

Made with [Phaser](https://phaser.io/), TypeScript, and [Vite](https://vite.dev/).

## Credits

All art and sounds are made in code. The fonts are [Zen Antique](https://fonts.google.com/specimen/Zen+Antique) and [Zen Kaku Gothic New](https://fonts.google.com/specimen/Zen+Kaku+Gothic+New), used under the SIL Open Font License 1.1.
