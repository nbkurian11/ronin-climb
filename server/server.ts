import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, type WebSocket } from 'ws';
import { LIMITS, readClientMessage, type ServerMessage } from '../shared/protocol.ts';
import { Rooms, type Connection } from './rooms.ts';

// The networking around the room rules: who may connect, how big and how often messages
// can be, and noticing dead connections. It's plain Node plus the small `ws` library.

export interface ServerOptions {
  port: number;
  /**
   * Websites allowed to connect, or 'localhost' for any page on this computer.
   * Browsers always send this truthfully; other programs can lie.
   */
  allowedOrigins: string[] | 'localhost';
}

const MAX_CONNECTIONS = 450;
/** Hang up on someone who connects but doesn't join a room. */
const LOBBY_TIMEOUT_MS = 20_000;
/** Check this often that each connection still answers. */
const HEARTBEAT_MS = 5_000;
const TICK_MS = 100;
/** Bad messages allowed before hanging up. The game itself never sends one. */
const MAX_BAD_MESSAGES = 5;

/** The clock both players are matched to. It only ever moves forward, unlike the computer's own. */
const serverNow = () => performance.timeOrigin + performance.now();

export async function startServer({ port, allowedOrigins }: ServerOptions) {
  const isAllowed = (origin = '') =>
    allowedOrigins === 'localhost' ? /^http:\/\/localhost:\d+$/.test(origin) : allowedOrigins.includes(origin);
  const rooms = new Rooms(serverNow, console.log);
  const http = createServer((_req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain' }).end('Ronin Climb race server is running.\n');
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: LIMITS.messageBytes, perMessageDeflate: false });

  http.on('upgrade', (req, socket, head) => {
    const refuse = (status: string) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
    socket.on('error', () => socket.destroy());
    if (!isAllowed(req.headers.origin)) return refuse('403 Forbidden');
    if (wss.clients.size >= MAX_CONNECTIONS) return refuse('503 Service Unavailable');
    wss.handleUpgrade(req, socket, head, (ws) => welcome(ws));
  });

  function welcome(ws: WebSocket): void {
    const send = (m: ServerMessage) => {
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m));
    };
    let thrownOut = false;
    const connection: Connection = {
      send,
      close(code) {
        thrownOut = true;
        send({ type: 'error', code });
        ws.close(4000, code);
      },
    };

    // Rate limit as a bucket: it refills steadily, each message takes one, empty means too fast.
    let allowance: number = LIMITS.messageBurst;
    let lastRefill = performance.now();
    let bad = 0;
    ws.on('message', (data, isBinary) => {
      if (ws.readyState !== ws.OPEN) return; // already hanging up
      const now = performance.now();
      allowance = Math.min(LIMITS.messageBurst, allowance + ((now - lastRefill) / 1000) * LIMITS.messagesPerSecond);
      lastRefill = now;
      if (--allowance < 0) return connection.close('too-fast');
      const message = isBinary ? undefined : readClientMessage(data.toString());
      if (message) rooms.handle(connection, message);
      else if (++bad >= MAX_BAD_MESSAGES) connection.close('bad-message');
    });

    // A cable pulled out sends no goodbye, so ask every few seconds and give up if there's no answer.
    let answered = true;
    ws.on('pong', () => (answered = true));
    const heartbeat = setInterval(() => {
      if (!answered) return ws.terminate();
      answered = false;
      ws.ping();
    }, HEARTBEAT_MS);
    const lobbyTimer = setTimeout(() => {
      if (!rooms.has(connection)) ws.close(4001, 'idle');
    }, LOBBY_TIMEOUT_MS);

    ws.on('error', (e: NodeJS.ErrnoException) => {
      // The ws library's own errors mean broken rules, like a message over the size limit.
      // Anything else is just a bad connection, and that player may come back.
      if (e.code?.startsWith('WS_ERR')) thrownOut = true;
      ws.terminate();
    });
    ws.on('close', () => {
      clearInterval(heartbeat);
      clearTimeout(lobbyTimer);
      rooms.disconnected(connection, thrownOut);
    });
  }

  const ticker = setInterval(() => rooms.tick(), TICK_MS);
  await new Promise<void>((ready, failed) => http.once('error', failed).listen(port, ready));
  return {
    port: (http.address() as AddressInfo).port,
    rooms,
    async stop() {
      clearInterval(ticker);
      for (const ws of wss.clients) ws.terminate();
      await new Promise((done) => http.close(done));
    },
  };
}
