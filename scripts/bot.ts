// A simple robot player. It follows a list of ledges, using only what a person can: left, right,
// jump and slash. If it can finish, so can you. It runs inside the page, so it can't import anything.

/** Ledges to land on, bottom to top: [row, first column, last column] of the level's text. */
type Ledge = [row: number, from: number, to: number];

const GARDEN: Ledge[] = [[87, 1, 29], [85, 30, 38], [82, 22, 26], [79, 13, 18]];
const ONI_HALL: Ledge[] = [[73, 13, 16], [71, 20, 38], [68, 33, 36], [65, 23, 29], [62, 15, 19], [59, 7, 11], [56, 15, 38], [53, 30, 34]];
const PIT: Ledge[] = [[47, 30, 34], [44, 20, 25], [41, 11, 15], [38, 3, 7], [35, 12, 14], [32, 16, 17], [32, 21, 21], [32, 26, 27], [32, 31, 31], [33, 36, 38], [30, 31, 35], [27, 21, 27], [24, 30, 35], [21, 19, 25]];
const TOP: Ledge[] = [[12, 11, 14], [9, 18, 21], [7, 25, 38]];
export const ROUTES: Record<'safe' | 'shortcuts', Ledge[]> = {
  safe: [...GARDEN, [76, 4, 9], ...ONI_HALL, [50, 23, 26], ...PIT, [18, 9, 14], [15, 3, 7], ...TOP],
  shortcuts: [...GARDEN, [76, 18, 19], ...ONI_HALL, [50, 38, 38], ...PIT, [18, 21, 22], [15, 16, 17], ...TOP],
};

export interface BotResult {
  won: boolean;
  /** The time on the game's timer. */
  ms: number;
  deaths: number;
  /** Where he was in each frame: time, x, y and pose. */
  path: [t: number, x: number, y: number, pose: string][];
  stuckAt?: string;
}

/** Take over the controls of the running level. Returns a function that says where he's got to. */
export function steer(route: Ledge[]): () => string {
  const TILE = 32;
  const scene = (window as any).game.scene.getScene('Game');
  const level: string[] = [];
  const { step } = scene;
  for (const t of scene.children.list) if (t.layer?.data) for (const row of t.layer.data) level.push(row.map((c: any) => (c.index === 0 ? '#' : c.index === 1 ? '=' : '.')).join(''));
  const spikes: { x: number; y: number }[] = scene.children.list.filter((o: any) => o.type === 'Zone' && o.width === 24).map((o: any) => ({ x: o.x, y: o.y }));
  const keys = { left: false, right: false, jumpHeld: false, jumpPressed: false, slashPressed: false, enabled: true };
  scene.controls = keys;

  let goal = 1;
  let backing = false; // walking away from the edge, for a run-up
  let calm = 0; // steps to wait before slashing again
  const { player } = scene;
  scene.step = function () {
    const feet = player.body.bottom;
    const row = Math.round(feet / TILE);
    const on = (l: Ledge) => player.onGround && row === l[0] && player.x > l[1] * TILE - 8 && player.x < (l[2] + 1) * TILE + 8;
    for (let i = route.length - 1; i > 0; i--) if (on(route[i])) goal = Math.max(goal, i + 1); // landed
    if (player.onGround) for (let i = 0; i < route.length; i++) if (on(route[i])) goal = i + 1; // or fell back down
    const last = goal >= route.length;
    const here = route[Math.min(goal, route.length) - 1];
    const next = last ? ([7, 35, 35] as Ledge) : route[goal];
    const left = next[1] * TILE + 10;
    const right = (next[2] + 1) * TILE - 10;
    const target = Math.min(right, Math.max(left, player.x));
    let dir = Math.abs(target - player.x) < 3 ? 0 : Math.sign(target - player.x);
    keys.jumpPressed = keys.slashPressed = false;

    if (player.onGround) {
      keys.jumpHeld = false;
      const ahead = (o: { x: number; y: number }, reach: number) => (o.x - player.x) * (dir || 1) > 0 && Math.abs(o.x - player.x) < reach && Math.abs(o.y - feet) < 40;
      const edge = dir > 0 ? (here[2] + 1) * TILE : here[1] * TILE;
      // Jump at the edge, or as soon as the next ledge is close enough to reach.
      const across = dir === 0 ? 0 : Math.max(0, dir > 0 ? left - player.x : player.x - right);
      const canReach = across < 60 || Math.abs(edge - player.x) < 14;
      const speed = player.body.velocity.x * dir;
      const room = Math.min(80, (here[2] + 1 - here[1]) * TILE - 24);
      if (!last && across >= 60 && Math.abs(edge - player.x) < 40 && speed < 200) backing = true;
      if (backing && Math.abs(edge - player.x) >= room) backing = false;
      if (backing) dir = -dir;
      else if (spikes.some((s) => ahead(s, 46)) || (!last && canReach)) keys.jumpPressed = keys.jumpHeld = true;
    }
    if (player.body.velocity.y > 0) keys.jumpHeld = false;
    keys.left = dir < 0;
    keys.right = dir > 0;
    if (calm > 0) calm--;
    else if (scene.enemies.some((e: any) => Math.abs(e.y - player.y) < 44 && Math.abs(e.x - player.x) < 74 && (e.x - player.x) * player.facing > -10)) (keys.slashPressed = true), (calm = 34);
    step.call(scene);
  };

  return () => `ledge ${goal} (${route[goal]}), x ${player.x.toFixed(0)}, row ${(player.body.bottom / TILE).toFixed(1)}`;
}

/**
 * Play one run as fast as the computer can, on a made-up clock.
 * @param frames how long each frame takes in ms; the list repeats
 * @param dieAt times to be killed at, to see what respawning does
 */
export function playRun(takeOver: typeof steer, route: Ledge[], frames: number[], dieAt: number[] = []): BotResult {
  const { game } = window as any;
  const scene = game.scene.getScene('Game');
  const real = { date: Date.now, render: game.scene.render };
  let clock = performance.now();
  Date.now = () => clock;
  performance.now = () => clock;
  game.scene.render = () => {};
  game.loop.stop();
  const tick = (ms: number) => game.loop.step((clock += ms));
  scene.scene.start('Game', {});
  tick(1000 / 60);
  tick(1000 / 60);
  const where = takeOver(route);
  const { player } = scene;

  const path: BotResult['path'] = [];
  const deadlines = [...dieAt];
  let i = 0;
  while (!scene.won && scene.elapsedMs < 120_000) {
    tick(frames[i++ % frames.length]);
    if (deadlines.length && scene.elapsedMs > deadlines[0] && !player.dead) (deadlines.shift(), scene.killPlayer());
    path.push([scene.elapsedMs, player.x, player.y, player.pose]);
  }
  const result: BotResult = { won: scene.won, ms: scene.elapsedMs, deaths: scene.deaths, path, stuckAt: scene.won ? undefined : where() };
  delete scene.step;
  Date.now = real.date;
  delete (performance as any).now;
  game.scene.render = real.render;
  scene.scene.start('Game', {});
  game.loop.start(game.loop.callback);
  return result;
}
