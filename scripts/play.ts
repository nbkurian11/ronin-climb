import { createServer as createVite } from 'vite';
import { playRun, ROUTES, steer, type BotResult } from './bot.ts';
import { openPage } from './browser.ts';

// Lets the robot player climb the whole level in the real game, on both routes and at several
// frame rates: npm run play. If it can't finish, a change has probably broken a jump.

const vite = await createVite({ server: { port: 5197, strictPort: true, hmr: false }, logLevel: 'error' });
await vite.listen();
let failed = false;
const table: Record<string, object> = {};
try {
  const page = await openPage('http://localhost:5197/ronin-climb/', { size: [960, 600] });
  await page.until(`window.game?.scene.isActive('Menu')`, 60_000);
  for (const [name, route] of Object.entries(ROUTES))
    for (const [rate, frames] of Object.entries({ '30 fps': [1000 / 30], '60 fps': [1000 / 60], '144 fps': [1000 / 144], 'stutters': [17, 16, 17, 50, 16, 90] })) {
      const r = await page.run<BotResult>(`(${playRun})(${steer}, ${JSON.stringify(route)}, ${JSON.stringify(frames)})`);
      failed ||= !r.won;
      table[`${name}, ${rate}`] = { finished: r.won, seconds: (r.ms / 1000).toFixed(2), deaths: r.deaths, 'stuck at': r.stuckAt ?? '' };
    }
  await page.close();
} finally {
  await vite.close();
}
console.table(table);
process.exit(failed ? 1 : 0);
