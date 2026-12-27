import { beforeEach, describe, expect, it } from 'vitest';
import { Rooms, type Connection } from '../server/rooms';
import { LIMITS, PROTOCOL_VERSION as v, type ClientMessage, type RoomState, type ServerMessage } from '../shared/protocol';

let now = 0;
let rooms: Rooms;

/** A pretend player: remembers everything the server sent. */
class FakePlayer implements Connection {
  inbox: ServerMessage[] = [];
  closed: string | undefined;
  send(m: ServerMessage) {
    this.inbox.push(m);
  }
  close(code: string) {
    this.closed = code;
    rooms.disconnected(this); // the real server does this when the socket shuts
  }
  says(m: ClientMessage) {
    rooms.handle(this, m);
    return this;
  }
  last<T extends ServerMessage['type']>(type: T) {
    return this.inbox.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type).at(-1);
  }
  get state(): RoomState {
    return this.last('room')!;
  }
}

const host = () => new FakePlayer().says({ type: 'create', v });
const guest = (room: string) => new FakePlayer().says({ type: 'join', v, room });
function pair() {
  const a = host();
  return { a, b: guest(a.state.room) };
}

beforeEach(() => {
  now = 1_000_000;
  rooms = new Rooms(() => now);
});

describe('joining', () => {
  it('gives the first player a code, and lets a second one in with it', () => {
    const { a, b } = pair();
    expect(a.state).toMatchObject({ you: 0, rival: 'here' });
    expect(b.state).toMatchObject({ you: 1, rival: 'here', room: a.state.room });
  });
  it('gives each player a different private token', () => {
    const { a, b } = pair();
    expect(a.last('welcome')!.token).not.toBe(b.last('welcome')!.token);
    expect(JSON.stringify(b.inbox)).not.toContain(a.last('welcome')!.token);
  });
  it('turns away a third player without disturbing the two inside', () => {
    const { a, b } = pair();
    const before = a.inbox.length + b.inbox.length;
    expect(guest(a.state.room).closed).toBe('full');
    expect(a.inbox.length + b.inbox.length).toBe(before);
  });
  it('says so when the room does not exist', () => {
    expect(guest('AAAAAA').closed).toBe('not-found');
  });
  it('asks an outdated game to refresh', () => {
    expect(new FakePlayer().says({ type: 'create', v: v + 1 }).closed).toBe('version');
  });
  it('ignores a second create or join from someone already in a room', () => {
    const a = host().says({ type: 'create', v });
    expect(rooms.count).toBe(1);
    expect(a.closed).toBeUndefined();
  });
  it('ignores race messages from someone outside a room', () => {
    const p = new FakePlayer().says({ type: 'ready' }).says({ type: 'leave' });
    expect(p.inbox).toEqual([]);
  });
  it('stops making rooms when there are too many', () => {
    for (let i = 0; i < 200; i++) host();
    expect(host().closed).toBe('busy');
  });
});

describe('leaving the lobby', () => {
  it('frees the seat for someone else', () => {
    const { a, b } = pair();
    b.says({ type: 'leave' });
    expect(a.state.rival).toBe('none');
    expect(guest(a.state.room).state).toMatchObject({ you: 1, rival: 'here' });
  });
  it('deletes the room when the last player leaves', () => {
    const { a, b } = pair();
    a.says({ type: 'leave' });
    b.says({ type: 'leave' });
    expect(rooms.count).toBe(0);
  });
  it('closes rooms nobody has touched for half an hour', () => {
    const a = host();
    now += 31 * 60_000;
    rooms.tick();
    expect(a.closed).toBe('not-found');
    expect(rooms.count).toBe(0);
  });
});

describe('the countdown', () => {
  it('starts only when both are ready, at the same server time for both', () => {
    const { a, b } = pair();
    a.says({ type: 'ready' });
    expect(b.state).toMatchObject({ ready: [true, false], startAt: null });
    b.says({ type: 'ready' });
    expect(a.state.startAt).toBe(now + LIMITS.countdownMs);
    expect(b.state.startAt).toBe(a.state.startAt);
  });
  it('cannot be started alone', () => {
    const a = host().says({ type: 'ready' });
    expect(a.state.ready).toEqual([false, false]);
    guest(a.state.room).says({ type: 'ready' });
    expect(a.state.startAt).toBeNull();
  });
  it('is not restarted by pressing ready again', () => {
    const { a, b } = pair();
    a.says({ type: 'ready' });
    b.says({ type: 'ready' });
    const { startAt } = a.state;
    now += 1000;
    a.says({ type: 'ready' });
    b.says({ type: 'ready' });
    expect(a.state.startAt).toBe(startAt);
  });
  it('is called off if someone leaves during it', () => {
    const { a, b } = pair();
    a.says({ type: 'ready' });
    b.says({ type: 'ready' });
    b.says({ type: 'leave' });
    expect(a.state).toMatchObject({ rival: 'none', startAt: null });
  });
  it('forgets that you were ready when your friend leaves', () => {
    const { a, b } = pair();
    a.says({ type: 'ready' });
    b.says({ type: 'leave' });
    guest(a.state.room).says({ type: 'ready' });
    expect(a.state.startAt).toBeNull();
  });
});

it('answers a ping with the server time', () => {
  expect(new FakePlayer().says({ type: 'ping', t: 5 }).last('pong')).toEqual({ type: 'pong', t: 5, now });
});
