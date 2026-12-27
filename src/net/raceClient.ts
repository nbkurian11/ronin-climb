import { PROTOCOL_VERSION, type ClientMessage, type ErrorCode, type RoomState, type ServerMessage } from '../../shared/protocol';

/** Why we're not in a room: something the server said, or no server at all. */
export type Problem = ErrorCode | 'offline';

/** Give up on a first connection after this long. */
const CONNECT_TIMEOUT_MS = 10_000;

/**
 * One player's connection to a race room. It knows nothing about Phaser: scenes read its
 * fields and get told when something changed.
 */
export class RaceClient {
  room: RoomState | undefined;
  problem: Problem | undefined;

  private socket: WebSocket | undefined;
  private listeners = new Set<() => void>();
  private left = false;

  /** @param join room to join; leave it out to make a new one */
  constructor(
    private url: string,
    private join?: string,
  ) {
    this.connect();
  }

  /** Be told about any change. Returns a function that stops it. */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  ready(): void {
    this.send({ type: 'ready' });
  }

  leave(): void {
    if (this.left) return;
    this.send({ type: 'leave' });
    this.left = true;
    this.socket?.close();
    this.listeners.clear();
  }

  private connect(): void {
    const socket = new WebSocket(this.url);
    this.socket = socket;
    const timeout = setTimeout(() => socket.close(), CONNECT_TIMEOUT_MS);
    socket.onopen = () => {
      clearTimeout(timeout);
      const v = PROTOCOL_VERSION;
      this.send(this.join ? { type: 'join', v, room: this.join } : { type: 'create', v });
    };
    socket.onmessage = (e) => this.receive(JSON.parse(String(e.data)) as ServerMessage);
    socket.onclose = () => {
      clearTimeout(timeout);
      if (this.left || this.socket !== socket) return;
      this.fail(this.problem ?? 'offline');
    };
  }

  private receive(m: ServerMessage): void {
    if (m.type === 'room') this.room = m;
    else if (m.type === 'error') return this.fail(m.code);
    this.changed();
  }

  private send(m: ClientMessage): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m));
  }

  private fail(problem: Problem): void {
    this.problem = problem;
    this.room = undefined;
    this.changed();
  }

  private changed(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
