import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer as createVite } from 'vite';
import { startServer } from '../server/server.ts';
import type { PackedSnapshot } from '../shared/protocol.ts';
import { ROUTES, steer } from './bot.ts';
import { openPage, sleep, type OpenOptions } from './browser.ts';
import { startLagProxy } from './lagProxy.ts';

// Records what the game really sends to the server during races: node scripts/recordRaces.ts
// Robots race each other in real browsers through the real server, in different conditions.
// tests/moves.test.ts checks that the server accepts every one of these runs.

interface Racer {
  name: string;
  route: keyof typeof ROUTES;
  dieAt?: number[];
  /** Freeze the page now and then, for this long. */
  freezeMs?: number;
  /** Slow the processor down this many times. */
  slow?: number;
  lag?: [delay: number, wobble: number];
  /** Drop the connection at this time, for a while. */
  dropAt?: number;
  browser?: OpenOptions;
}
const RACES: [Racer, Racer][] = [
  [{ name: 'normal', route: 'safe' }, { name: 'deaths', route: 'shortcuts', dieAt: [6000, 14_000, 25_000] }],
  [{ name: 'freezes', route: 'shortcuts', freezeMs: 140, slow: 3 }, { name: 'slow connection', route: 'safe', lag: [250, 100], dropAt: 9000, dieAt: [9500] }],
];
const only = process.argv[2] ? [RACES[Number(process.argv[2]) - 1]] : RACES;

const vite = await createVite({ server: { port: 5196, strictPort: true, hmr: false }, logLevel: 'error' });
await vite.listen();
const server = await startServer({ port: 0, allowedOrigins: 'localhost' });
const folder = new URL('../tests/races/', import.meta.url);
mkdirSync(folder, { recursive: true });

for (const pair of only) {
  let room = '';
  const racers = [];
  for (const racer of pair) {
    const proxy = racer.lag && (await startLagProxy({ port: 0, target: server.port, delay: racer.lag[0], wobble: racer.lag[1] }));
    const page = await openPage(`http://localhost:5196/ronin-climb/?serverPort=${proxy?.port ?? server.port}${room && `&room=${room}`}`, { size: [900, 560], ...racer.browser });
    await page.until(`window.game?.scene.isActive('${room ? 'Lobby' : 'Menu'}')`, 60_000);
    if (!room) await page.run(`game.scene.getScene('Menu').scene.start('Lobby', {}); 0`);
    await page.until(`game.scene.getScene('Lobby').client?.room`);
    room = await page.run(`game.scene.getScene('Lobby').client.room.room`);
    racers.push({ racer, page, proxy });
  }
  await sleep(1500); // time to match clocks
  for (const { page } of racers) await page.tap('Enter');
  await Promise.all(
    racers.map(async ({ racer, page, proxy }) => {
      await page.until(`game.scene.isActive('Game') && game.scene.getScene('Game').race`);
      if (racer.slow) await page.send('Emulation.setCPUThrottlingRate', { rate: racer.slow });
      await page.run(`{
        (${steer})(${JSON.stringify(ROUTES[racer.route])});
        const s = game.scene.getScene('Game'), c = s.race.client, sent = (window.sent = []);
        const pack = (p) => [Math.round(p.t), Math.round(p.x), Math.round(p.y), ['idle', 'run', 'jump', 'fall', 'land', 'slash', 'dead'].indexOf(p.pose) * 2 + (p.facing === 1 ? 1 : 0)];
        const connected = () => c.socket?.readyState === 1 && !c.reconnecting;
        const pos = c.sendPosition, fin = c.sendFinish;
        c.sendPosition = function (p) { if (connected()) sent.push(pack(p)); return pos.call(this, p); };
        c.sendFinish = function (p) { window.finish ??= pack(p); return fin.call(this, p); };
        const dieAt = ${JSON.stringify(racer.dieAt ?? [])};
        s.events.on('update', () => { if (dieAt.length && s.race.time > dieAt[0] && !s.player.dead) (dieAt.shift(), s.killPlayer()); });
        ${racer.freezeMs ? `setInterval(() => { const end = performance.now() + Math.random() * ${racer.freezeMs}; while (performance.now() < end); }, 700);` : ''}
      } 0`);
      if (racer.dropAt && proxy) {
        await page.until(`game.scene.getScene('Game').race.time > ${racer.dropAt}`, 30_000);
        proxy.block();
        await sleep(2500);
        proxy.unblock();
      }
      await page.until('window.finish', 70_000);
      const { positions, finish } = await page.run<{ positions: PackedSnapshot[]; finish: PackedSnapshot }>('({ positions: sent, finish })');
      writeFileSync(new URL(`${racer.name.replaceAll(' ', '-')}.json`, folder), `${JSON.stringify({ positions, finish })}\n`);
      console.log(`${racer.name}: ${positions.length} positions, finished in ${(finish[0] / 1000).toFixed(2)} s`);
    }),
  );
  await sleep(3000);
  for (const { racer, page } of racers) console.log(`  ${racer.name} sees:`, await page.run(`JSON.stringify(game.scene.getScene('Game').race.client.room?.result)`));
  for (const { page, proxy } of racers) (await page.close(), proxy?.stop());
}
await server.stop();
await vite.close();
process.exit(0);
