import { createServer as createVite } from 'vite';
import { WebSocket } from 'ws';
import { startServer } from '../server/server.ts';
import { PROTOCOL_VERSION } from '../shared/protocol.ts';
import { openPage, sleep, type Page } from './browser.ts';

// Measures how smooth the game is, in a real browser window on this computer:
//   npm run measure                 at the screen's own refresh rate
//   npm run measure -- --hz 144     run the game at 144 fps, whatever the screen can show
//   npm run measure -- --unlimited  no limit: how much speed is there to spare?
//   npm run measure -- --4k         pretend to have a 4K screen
//   npm run measure -- --only race  just one of: garden, pit, race
//   npm run measure -- --slow 4     pretend the processor is 4 times slower
// It opens Playwright's own test browser: npx playwright install chromium
// Don't touch the computer while it runs, and plug a laptop in.

const args = process.argv.slice(2);
const option = (name: string) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : undefined);
const hz = option('--hz');
const slow = option('--slow');
const unlimited = args.includes('--unlimited');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : undefined;
const SECONDS = option('--seconds') ?? 8;

/** Lets frames through at a steady rate. Needs vsync off, or the screen's own rate would win. */
const limitTo = (rate: number) => `{
  const real = window.requestAnimationFrame.bind(window);
  const gap = 1000 / ${rate};
  let next = 0, waiting = [], asked = false, ids = 0;
  const tick = () => {
    asked = false;
    const now = performance.now();
    if (now < next) return ask();
    next = Math.max(next + gap, now - gap);
    const due = waiting; waiting = [];
    for (const { f } of due) f(now);
  };
  const ask = () => { if (!asked) { asked = true; real(tick); } };
  window.requestAnimationFrame = (f) => { waiting.push({ id: ++ids, f }); ask(); return ids; };
  window.cancelAnimationFrame = (id) => { waiting = waiting.filter((w) => w.id !== id); };
}`;

/** Runs in the page: notes down every frame, and how long each key press takes to show. */
function probe(): void {
  const game = (window as any).game;
  const scene = game.scene.getScene('Game');
  const m = ((window as any).measured = { frames: [] as number[], cpu: [] as number[], gpu: [] as number[], delays: [] as { frames: number; ms: number }[], moves: [] as { dx: number; want: number }[] });
  const gl = game.renderer.gl as WebGLRenderingContext;
  const timer = gl.getExtension('EXT_disjoint_timer_query') as any;
  const queries: any[] = [];
  let frame = 0;
  let last = 0;
  let lastX = scene.player.x;
  let pressed: { frame: number; at: number; x: number } | undefined;

  window.addEventListener('keydown', (e) => {
    if (e.repeat || !e.code.startsWith('Arrow') || scene.player.dead || Math.abs(scene.player.body.velocity.x) > 1) return;
    pressed = { frame, at: performance.now(), x: scene.player.x };
  }, true);

  const step = game.loop.callback;
  game.loop.callback = (time: number, delta: number) => {
    frame++;
    const start = performance.now();
    const query = timer?.createQueryEXT();
    if (query) timer.beginQueryEXT(timer.TIME_ELAPSED_EXT, query);
    step(time, delta);
    if (query) (timer.endQueryEXT(timer.TIME_ELAPSED_EXT), queries.push(query));
    const now = performance.now();
    m.cpu.push(now - start);
    if (last) m.frames.push(time - last);
    while (queries.length && timer.getQueryObjectEXT(queries[0], timer.QUERY_RESULT_AVAILABLE_EXT)) {
      const q = queries.shift();
      if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) m.gpu.push(timer.getQueryObjectEXT(q, timer.QUERY_RESULT_EXT) / 1e6);
      timer.deleteQueryEXT(q);
    }

    const { player } = scene;
    // Steady running should move him the same distance every frame.
    if (last && Math.abs(player.body.velocity.x) > 319 && !player.body.blocked.left && !player.body.blocked.right && !player.dead && scene.hitStopMs <= 0)
      m.moves.push({ dx: Math.abs(player.x - lastX), want: (320 * (time - last)) / 1000 });
    if (player.dead) pressed = undefined; // died before the press could do anything
    if (pressed && Math.abs(player.x - pressed.x) > 0.01) {
      m.delays.push({ frames: frame - pressed.frame, ms: now - pressed.at });
      pressed = undefined;
    }
    lastX = player.x;
    last = time;
  };
}

const middle = (n: number[]) => [...n].sort((a, b) => a - b)[n.length >> 1] ?? NaN;
const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;

async function report(page: Page, name: string) {
  const m = await page.run<{ frames: number[]; cpu: number[]; gpu: number[]; delays: { frames: number; ms: number }[]; moves: { dx: number; want: number }[] }>('measured');
  const slowest = [...m.frames].sort((a, b) => b - a).slice(0, Math.max(1, Math.round(m.frames.length / 100)));
  const uneven = m.moves.filter(({ dx, want }) => dx < want * 0.5 || dx > want * 1.5).length;
  return {
    where: name,
    'avg fps': (1000 / mean(m.frames)).toFixed(1),
    'slowest 1% (fps)': (1000 / mean(slowest)).toFixed(1),
    'script ms': `${mean(m.cpu).toFixed(2)} (worst 1%: ${mean([...m.cpu].sort((a, b) => b - a).slice(0, Math.ceil(m.cpu.length / 100))).toFixed(1)})`,
    'graphics ms': m.gpu.length ? middle(m.gpu).toFixed(2) : '?',
    'key to move, frames': `${mean(m.delays.map((d) => d.frames)).toFixed(2)} (max ${Math.max(...m.delays.map((d) => d.frames))}, n=${m.delays.length})`,
    'key to move, ms': mean(m.delays.map((d) => d.ms)).toFixed(1),
    'uneven steps': `${((uneven / m.moves.length) * 100).toFixed(1)}%`,
  };
}

/** Run right, run left, stop, over and over, jumping now and then. Always the same, except for tiny random waits so presses land anywhere in a frame. */
async function play(page: Page, seconds: number) {
  const end = Date.now() + seconds * 1000;
  for (let i = 0; Date.now() < end; i++) {
    const key = i % 2 ? 'ArrowLeft' : 'ArrowRight';
    await page.down(key);
    await sleep(200);
    if (i % 3 === 0) await page.tap('Space', 90);
    if (i % 3 === 1) await page.tap('KeyJ', 40);
    await sleep(200);
    await page.up(key);
    await sleep(260 + Math.random() * 40);
  }
}

/** A friend without a browser: joins the room, gets ready, and runs up and down near the start. */
function friend(url: string, origin: string, room: string) {
  const ws = new WebSocket(url, { origin });
  let startAt: number | null = null;
  let offset = 0;
  const send = (m: object) => ws.send(JSON.stringify(m));
  ws.on('open', () => (send({ type: 'join', v: PROTOCOL_VERSION, room }), send({ type: 'ping', t: performance.now() }), send({ type: 'ready' })));
  ws.on('message', (d) => {
    const m = JSON.parse(String(d));
    if (m.type === 'pong') offset = m.now - (m.t + performance.now()) / 2;
    if (m.type === 'room') startAt = m.startAt;
  });
  const timer = setInterval(() => {
    const t = startAt === null ? -1 : Math.round(performance.now() + offset - startAt);
    if (t <= 0) return;
    const swing = (t / 1000) % 2;
    send({ type: 'pos', s: [t, Math.round(90 + 260 * (swing < 1 ? swing : 2 - swing)), 2764, swing < 1 ? 3 : 2] });
  }, 50);
  return () => (clearInterval(timer), ws.close());
}

const vite = await createVite({ server: { port: 5199, strictPort: true, hmr: false }, logLevel: 'error' });
await vite.listen();
const server = await startServer({ port: 8797, allowedOrigins: 'localhost' });
const origin = 'http://localhost:5199';
const url = `${origin}/ronin-climb/?serverPort=${server.port}`;
const open = async () => {
  const page = await openPage(url, { unlimited: unlimited || hz !== undefined, before: hz ? limitTo(hz) : undefined, ...(args.includes('--4k') ? { size: [1920, 1080] as [number, number], pixelRatio: 2 } : {}) });
  if (slow) await page.send('Emulation.setCPUThrottlingRate', { rate: slow });
  await page.until(`window.game?.scene.isActive('Menu')`, 60_000);
  return page;
};
const start = async (page: Page, column: number, row: number) => {
  await page.run(`game.scene.getScene('Menu').scene.start('Game', {}); 0`);
  await page.until(`game.scene.isActive('Game')`);
  await sleep(300);
  // The dead come back here too, so the whole measurement stays in one place.
  await page.run(`{ const s = game.scene.getScene('Game'); s.respawnPoint = { x: ${column * 32 + 16}, y: ${row * 32 + 8} }; s.player.setPosition(s.respawnPoint.x, s.respawnPoint.y); s.player.body.reset(s.respawnPoint.x, s.respawnPoint.y); } 0`);
  await sleep(1500);
};

const rows: Awaited<ReturnType<typeof report>>[] = [];
try {
  for (const [name, column, row] of [['garden', 5, 86], ['spike pit', 17, 32]] as const) {
    if (only && !name.includes(only)) continue;
    const page = await open();
    if (!rows.length) console.log(await page.run<string>(`innerWidth + 'x' + innerHeight + ' window, ' + devicePixelRatio + ' pixel ratio, canvas ' + game.canvas.width + 'x' + game.canvas.height`), `| hz: ${hz ?? (unlimited ? 'unlimited' : "screen's own")} | processor ${slow ?? 1}x slower`);
    await start(page, column, row);
    await page.run(`(${probe})()`);
    await play(page, SECONDS);
    rows.push(await report(page, name));
    await page.close();
  }
  if (!only || only === 'race') {
    const page = await open();
    await page.run(`game.scene.getScene('Menu').scene.start('Lobby', {}); 0`);
    await page.until(`game.scene.getScene('Lobby').client?.room`);
    const leave = friend(`ws://localhost:${server.port}`, origin, await page.run(`game.scene.getScene('Lobby').client.room.room`));
    await page.until(`game.scene.getScene('Lobby').client.room.rival === 'here'`);
    await sleep(1000);
    await page.tap('Enter');
    await page.until(`game.scene.isActive('Game') && !game.scene.getScene('Game').waiting`);
    await sleep(1000);
    await page.run(`(${probe})()`);
    await play(page, SECONDS);
    rows.push(await report(page, 'race'));
    leave();
    await page.close();
  }
} finally {
  await server.stop();
  await vite.close();
}
console.table(Object.fromEntries(rows.map(({ where, ...rest }) => [where, rest])));
process.exit(0);
