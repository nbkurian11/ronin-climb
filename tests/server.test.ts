import { afterEach, beforeEach, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { startServer } from '../server/server';
import { LIMITS, PROTOCOL_VERSION as v } from '../shared/protocol';

// These use a real server and real sockets, to check the limits around the room rules.
const ORIGIN = 'http://localhost:5173';
let server: Awaited<ReturnType<typeof startServer>>;
beforeEach(async () => void (server = await startServer({ port: 0, allowedOrigins: [ORIGIN] })));
afterEach(() => server.stop());

const connect = (origin?: string) => new WebSocket(`ws://localhost:${server.port}`, { origin });
const opened = (ws: WebSocket) => new Promise<void>((ok, no) => ws.once('open', ok).once('error', no));
const closed = (ws: WebSocket) => new Promise<{ code: number; why: string }>((ok) => ws.once('close', (code, why) => ok({ code, why: String(why) })));

it('makes a room over a real connection', async () => {
  const ws = connect(ORIGIN);
  await opened(ws);
  const first = new Promise<string>((ok) => ws.once('message', (d) => ok(String(d))));
  ws.send(JSON.stringify({ type: 'create', v }));
  expect(JSON.parse(await first)).toMatchObject({ type: 'welcome' });
  expect(server.rooms.count).toBe(1);
});
it.each([['another website', 'https://example.com'], ['no website', undefined]])('refuses %s', async (_name, origin) => {
  await expect(opened(connect(origin))).rejects.toThrow('403');
});
it("in 'localhost' mode, accepts any local port and nothing that only looks local", async () => {
  const local = await startServer({ port: 0, allowedOrigins: 'localhost' });
  const from = (origin: string) => opened(new WebSocket(`ws://localhost:${local.port}`, { origin }));
  await from('http://localhost:5199');
  await expect(from('http://localhost:80.evil.com')).rejects.toThrow('403');
  await expect(from('https://evil.com')).rejects.toThrow('403');
  await local.stop();
});
it('lets a player come back over a new connection', async () => {
  const listen = (ws: WebSocket, type: string) =>
    new Promise<any>((ok) => ws.on('message', (d) => JSON.parse(String(d)).type === type && ok(JSON.parse(String(d)))));
  const first = connect(ORIGIN);
  await opened(first);
  const welcome = listen(first, 'welcome');
  first.send(JSON.stringify({ type: 'create', v }));
  const { room, token } = await welcome;
  first.terminate();
  const second = connect(ORIGIN);
  await opened(second);
  const state = listen(second, 'room');
  second.send(JSON.stringify({ type: 'resume', v, room, token }));
  expect(await state).toMatchObject({ room, you: 0 });
});
it('hangs up on a message that is too big, and frees the room', async () => {
  const ws = connect(ORIGIN);
  await opened(ws);
  ws.send(JSON.stringify({ type: 'create', v }));
  const end = closed(ws);
  ws.send('x'.repeat(LIMITS.messageBytes + 1));
  expect((await end).code).toBe(1009); // "message too big"
  await expect.poll(() => server.rooms.count).toBe(0);
});
it('hangs up on someone sending far too fast', async () => {
  const ws = connect(ORIGIN);
  await opened(ws);
  const end = closed(ws);
  for (let i = 0; i < LIMITS.messageBurst + 20; i++) ws.send('{"type":"ping","t":1}');
  expect((await end).why).toBe('too-fast');
});
it('hangs up after a few nonsense messages', async () => {
  const ws = connect(ORIGIN);
  await opened(ws);
  const end = closed(ws);
  for (let i = 0; i < 5; i++) ws.send('nonsense');
  expect((await end).why).toBe('bad-message');
});
