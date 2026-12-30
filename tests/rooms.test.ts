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
    rooms.disconnected(this, true); // the real server does this when the socket shuts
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

/** Two players, just after "go". */
function racing() {
  const p = pair();
  p.a.says({ type: 'ready' });
  p.b.says({ type: 'ready' });
  now += LIMITS.countdownMs;
  return p;
}

/** Climb to the gate at top speed, then finish at time t. */
function climb(p: FakePlayer, t: number) {
  const startAt = p.state.startAt!;
  now = Math.max(now, startAt + t);
  p.says({ type: 'pos', s: [t - 100, 1050, 230, 5] });
  return p.says({ type: 'finish', s: [t, 1072, 204, 1] });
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

describe('movement', () => {
  const START_X = 80;
  const START_Y = 2764;
  const walk = (p: FakePlayer, t: number, x: number, y = START_Y, look = 3) => p.says({ type: 'pos', s: [t, x, y, look] });
  const heard = (p: FakePlayer) => p.inbox.filter((m) => m.type === 'pos').length;

  it('reaches the other player, and only them', () => {
    const { a, b } = racing();
    now += 100;
    walk(a, 100, START_X + 30);
    expect(b.last('pos')!.s).toEqual([100, START_X + 30, START_Y, 3]);
    expect(heard(a)).toBe(0);
  });
  it('is ignored before the race', () => {
    const { a, b } = pair();
    walk(a, 0, START_X);
    expect(heard(b)).toBe(0);
  });
  it.each([
    ['teleporting', 200, 1000, 300],
    ['moving in the future', 5000, 90, START_Y],
    ['going back in time', 50, 90, START_Y],
  ])('refuses %s, but play goes on', (_name, t, x, y) => {
    const { a, b } = racing();
    now += 200;
    walk(a, 100, 100);
    walk(a, t, x, y);
    expect(heard(b)).toBe(1);
    walk(a, 150, 110);
    expect(heard(b)).toBe(2);
  });
  it('allows appearing at a lantern only after dying', () => {
    const lantern = [5.5 * 32, 76 * 32 - 20] as const;
    const { a, b } = racing();
    now += 5000;
    walk(a, 3000, 900, 2300);
    walk(a, 3050, ...lantern);
    expect(heard(b)).toBe(1);
    walk(a, 3100, 900, 2300, 13); // dead
    walk(a, 3550, ...lantern);
    expect(heard(b)).toBe(3);
  });
  it('allows going back to the start, as after refreshing the page', () => {
    const { a, b } = racing();
    now += 5000;
    walk(a, 3000, 900, 2300);
    walk(a, 3050, START_X, START_Y);
    expect(heard(b)).toBe(2);
  });
});

describe('finishing', () => {
  it('waits for the second player, then names the faster one the winner', () => {
    const { a, b } = racing();
    climb(a, 41_000);
    expect(b.state).toMatchObject({ times: [41_000, null], result: null });
    climb(b, 43_500);
    expect(a.state).toMatchObject({ times: [41_000, 43_500], result: { winner: 0 } });
    expect(b.state.result).toEqual({ winner: 0 });
  });
  it('goes by race time, not by whose message arrives first', () => {
    const { a, b } = racing();
    now += 42_000;
    climb(a, 41_000);
    climb(b, 40_900); // was faster, but on a slower connection
    expect(a.state.result).toEqual({ winner: 1 });
  });
  it('can be a draw', () => {
    const { a, b } = racing();
    climb(a, 41_000);
    climb(b, 41_000);
    expect(a.state.result).toEqual({ winner: 'draw' });
  });
  it.each([
    ['away from the gate', [20_000, 80, 2764, 1]],
    ['impossibly early', [500, 1072, 204, 1]],
  ] as const)('is refused %s', (_name, s) => {
    const { a } = racing();
    now += 20_000;
    a.says({ type: 'finish', s: [...s] });
    expect(a.last('room')!.times).toEqual([null, null]);
  });
  // Measured in the game: leaping over the last oni into the gate. The finish is sent as
  // standing on the ground, up to 97 px below the last position, moments after it.
  it.each([
    ['16 ms after the last position', 16, 64],
    ['34 ms after it', 34, 92],
    ['50 ms after it', 50, 97],
  ])('counts when you jump into the gate, %s', (_name, ms, above) => {
    const { a, b } = racing();
    now += 27_110;
    a.says({ type: 'pos', s: [27_110 - ms, 1040, 204 - above, 7] });
    a.says({ type: 'finish', s: [27_110, 1046, 204, 1] });
    expect(b.state.times).toEqual([27_110, null]);
    climb(b, 34_890);
    expect(a.state.result).toEqual({ winner: 0 });
    expect(b.state.result).toEqual({ winner: 0 });
  });
  it('counts when it has the same time as the last position, at the gate', () => {
    const { a } = racing();
    now += 27_110;
    a.says({ type: 'pos', s: [27_110, 1040, 112, 7] });
    a.says({ type: 'finish', s: [27_110, 1046, 204, 1] });
    expect(a.state.times).toEqual([27_110, null]);
  });
  it.each([
    ['from the side', 700, 204],
    ['from below', 1072, 400],
    ['from high above', 1072, -100],
  ])('is refused when you teleport into the gate %s', (_name, x, y) => {
    const { a } = racing();
    now += 27_110;
    a.says({ type: 'pos', s: [27_076, x, y, 7] });
    a.says({ type: 'finish', s: [27_110, 1072, 204, 1] });
    expect(a.state.times).toEqual([null, null]);
  });
  it('counts only the first finish', () => {
    const { a, b } = racing();
    climb(a, 41_000);
    a.says({ type: 'finish', s: [41_050, 1072, 204, 1] });
    climb(b, 42_000);
    expect(a.state.times[0]).toBe(41_000);
  });
  it('ends 3 minutes after the first finish, for a player who gave up', () => {
    const { a } = racing();
    climb(a, 41_000);
    now += 3 * 60_000 + 1000;
    rooms.tick();
    expect(a.state).toMatchObject({ times: [41_000, null], result: { winner: 0 } });
  });
  it('allows a rematch, with a clean slate', () => {
    const { a, b } = racing();
    climb(a, 41_000);
    climb(b, 42_000);
    a.says({ type: 'ready' });
    b.says({ type: 'ready' });
    expect(a.state).toMatchObject({ startAt: now + LIMITS.countdownMs, times: [null, null], result: null });
  });
  it('lets the one who stays finish alone and win', () => {
    const { a, b } = racing();
    now += 10_000;
    b.says({ type: 'leave' });
    expect(a.state).toMatchObject({ rival: 'none', result: null });
    climb(a, 45_000);
    expect(a.state.result).toEqual({ winner: 0 });
  });
  it('still counts a finished player who then leaves', () => {
    const { a, b } = racing();
    climb(b, 41_000);
    b.says({ type: 'leave' });
    climb(a, 45_000);
    expect(a.state.result).toEqual({ winner: 1 });
  });
  it('keeps the result on screen when the other player leaves', () => {
    const { a, b } = racing();
    climb(a, 41_000);
    climb(b, 42_000);
    b.says({ type: 'leave' });
    expect(a.state).toMatchObject({ rival: 'none', times: [41_000, 42_000], result: { winner: 0 } });
  });
  it('keeps newcomers out until the race is over', () => {
    const { a, b } = racing();
    b.says({ type: 'leave' });
    expect(guest(a.state.room).closed).toBe('full');
    climb(a, 45_000);
    expect(guest(a.state.room).state.rival).toBe('here');
  });
});

describe('a finish the server refuses', () => {
  /** A teleport to the gate, sent again every 2 seconds like the game does. */
  function refused(p: FakePlayer, t: number, tries = 1) {
    now = Math.max(now, p.state.startAt! + t);
    for (let i = 0; i < tries; i++) {
      if (i) now += 2000;
      p.says({ type: 'finish', s: [t, 1072, 204, 1] });
      rooms.tick();
    }
  }
  const nearStart = (p: FakePlayer, t: number) => {
    now = Math.max(now, p.state.startAt! + t);
    p.says({ type: 'pos', s: [t, 100, 2764, 3] });
  };

  it('gives both players "no winner" within seconds, not a wrong one', () => {
    const { a, b } = racing();
    nearStart(b, 27_000);
    refused(b, 27_100, 4);
    expect(a.state.result).toBeNull(); // still climbing, so there's no hurry
    climb(a, 34_890);
    expect(a.state).toMatchObject({ times: [34_890, null], result: { winner: null } });
    expect(b.state.result).toEqual({ winner: null });
  });
  it('is given a few seconds to come right when the other player finished first', () => {
    const { a, b } = racing();
    climb(a, 27_000);
    nearStart(b, 34_000);
    refused(b, 34_100);
    expect(b.state.result).toBeNull();
    now += 5000;
    rooms.tick();
    expect(a.state.result).toEqual({ winner: null });
    expect(b.state.result).toEqual({ winner: null });
  });
  it('is forgotten if a later one is accepted', () => {
    const { a, b } = racing();
    now += 30_000;
    b.says({ type: 'finish', s: [31_000, 1072, 204, 1] }); // their clock runs a second fast
    now += 2000;
    b.says({ type: 'finish', s: [31_000, 1072, 204, 1] });
    climb(a, 35_000);
    expect(a.state).toMatchObject({ times: [35_000, 31_000], result: { winner: 1 } });
  });
  it('is forgotten if they are still climbing after all', () => {
    const { a, b } = racing();
    nearStart(b, 1000);
    refused(b, 1100);
    nearStart(b, 5000);
    climb(a, 34_000);
    now += 10_000;
    rooms.tick();
    expect(a.state.result).toBeNull();
  });
  it('still leaves no winner if that player then leaves', () => {
    const { a, b } = racing();
    nearStart(b, 27_000);
    refused(b, 27_100);
    b.says({ type: 'leave' });
    climb(a, 34_890);
    expect(a.state.result).toEqual({ winner: null });
  });
  it('allows a rematch with a clean slate', () => {
    const { a, b } = racing();
    nearStart(b, 27_000);
    refused(b, 27_100, 4);
    climb(a, 34_890);
    a.says({ type: 'ready' });
    b.says({ type: 'ready' });
    now += LIMITS.countdownMs;
    climb(a, 30_000);
    climb(b, 31_000);
    expect(b.state.result).toEqual({ winner: 0 });
  });
});

describe('dropping out and coming back', () => {
  const drop = (p: FakePlayer) => rooms.disconnected(p);
  const back = (p: FakePlayer) => new FakePlayer().says({ type: 'resume', v, room: p.state.room, token: p.last('welcome')!.token });

  it('keeps the seat, and tells the other player', () => {
    const { a, b } = racing();
    drop(b);
    expect(a.state).toMatchObject({ rival: 'away', result: null });
    now += LIMITS.reconnectMs - 1000;
    rooms.tick();
    const b2 = back(b);
    expect(b2.state).toMatchObject({ you: 1, rival: 'here', startAt: a.state.startAt });
    expect(a.state.rival).toBe('here');
  });
  it('gives the seat up after 15 seconds, and the one who stayed can still win', () => {
    const { a, b } = racing();
    drop(b);
    now += LIMITS.reconnectMs + 1;
    rooms.tick();
    expect(a.state.rival).toBe('none');
    expect(back(b).closed).toBe('not-found');
    climb(a, 45_000);
    expect(a.state.result).toEqual({ winner: 0 });
  });
  it('waits for a dropped player before naming a winner', () => {
    const { a, b } = racing();
    now += 40_000;
    drop(b);
    climb(a, 41_000);
    expect(a.state.result).toBeNull();
    const b2 = back(b);
    climb(b2, 40_500); // reached the gate while offline, reports it now
    expect(a.state.result).toEqual({ winner: 1 });
  });
  it('needs the right token', () => {
    const { a, b } = racing();
    drop(b);
    const thief = new FakePlayer().says({ type: 'resume', v, room: a.state.room, token: 'x'.repeat(22) });
    expect(thief.closed).toBe('not-found');
    expect(a.state.rival).toBe('away');
  });
  it('replaces an old connection the server still thought was alive', () => {
    const { a, b } = racing();
    const b2 = back(b);
    expect(b.closed).toBe('replaced');
    expect(b2.state.you).toBe(1);
    expect(a.state.rival).toBe('here');
  });
  it('does not start a race against someone who is away', () => {
    const { a, b } = pair();
    b.says({ type: 'ready' });
    drop(b);
    a.says({ type: 'ready' });
    expect(a.state.startAt).toBeNull();
  });
  it('shows a returning player where the other one is', () => {
    const { a, b } = racing();
    now += 100;
    a.says({ type: 'pos', s: [100, 110, 2764, 3] });
    drop(b);
    expect(back(b).last('pos')!.s).toEqual([100, 110, 2764, 3]);
  });
  it('deletes the room if nobody comes back', () => {
    const { a, b } = racing();
    drop(a);
    drop(b);
    now += LIMITS.reconnectMs + 1;
    rooms.tick();
    expect(rooms.count).toBe(0);
  });
});

it('answers a ping with the server time', () => {
  expect(new FakePlayer().says({ type: 'ping', t: 5 }).last('pong')).toEqual({ type: 'pong', t: 5, now });
});
