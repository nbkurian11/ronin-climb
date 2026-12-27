import { connect, createServer, type Socket } from 'node:net';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';

// A pretend bad connection. It sits between the game and the race server and holds back
// everything in both directions, so 100 ms here adds 200 ms to the ping.
//   npm run lag -- 100        delay in ms
//   npm run lag -- 100 40     plus up to 40 ms of random wobble
// Then open the game with ?serverPort=8788 in the address.

export async function startLagProxy(options: { port: number; target: number; delay: number; wobble?: number }) {
  const sockets = new Set<Socket>();
  let blocked = false;
  let silent = false;

  const pipeLate = (from: Socket, to: Socket) => {
    // A real connection never delivers out of order, so pieces wait in line. Giving each its own
    // timer isn't enough: two due at the same moment can go off the wrong way round.
    const waiting: { data: Buffer; at: number }[] = [];
    const deliver = () => {
      while (waiting.length && waiting[0].at <= performance.now()) {
        const { data } = waiting.shift()!;
        if (to.writable) to.write(data);
      }
      if (waiting.length) setTimeout(deliver, Math.max(1, waiting[0].at - performance.now()));
    };
    from.on('data', (data: Buffer) => {
      if (silent) return;
      waiting.push({ data, at: performance.now() + options.delay + Math.random() * (options.wobble ?? 0) });
      if (waiting.length === 1) setTimeout(deliver, options.delay);
    });
    from.on('close', () => to.destroy());
    from.on('error', () => to.destroy());
  };

  const server = createServer((game) => {
    if (blocked) return void game.destroy();
    const race = connect(options.target, 'localhost');
    for (const s of [game, race]) {
      s.setNoDelay(true);
      sockets.add(s);
      s.on('close', () => sockets.delete(s));
    }
    pipeLate(game, race);
    pipeLate(race, game);
  });
  await new Promise<void>((ready, failed) => server.once('error', failed).listen(options.port, ready));
  return {
    port: (server.address() as AddressInfo).port,
    /** Drop every connection and refuse new ones, like losing wifi. */
    block() {
      blocked = true;
      for (const s of sockets) s.destroy();
    },
    /** Lose everything without closing anything, like walking out of range. Only new connections recover. */
    goSilent() {
      silent = true;
    },
    unblock() {
      silent = false;
      blocked = false;
    },
    stop() {
      this.block();
      server.close();
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [delay = 100, wobble = 0] = process.argv.slice(2).map(Number);
  const { port } = await startLagProxy({ port: 8788, target: 8787, delay, wobble });
  console.log(`Adding ${delay} ms each way (up to ${wobble} ms of wobble). Open the game with ?serverPort=${port}`);
}
