import { describe, expect, it } from 'vitest';
import { pack, readClientMessage, unpack, type ClientMessage } from '../shared/protocol';
import { POSES } from '../shared/snapshot';

const TOKEN = 'abcdefghijklmnopqrstuv';

describe('messages from players', () => {
  it.each<ClientMessage>([
    { type: 'create', v: 1 },
    { type: 'join', v: 1, room: 'K7M2QX' },
    { type: 'resume', v: 1, room: 'K7M2QX', token: TOKEN },
    { type: 'ready' },
    { type: 'pos', s: [1200, 300, 2700, 3] },
    { type: 'finish', s: [41_000, 1072, 204, 1] },
    { type: 'ping', t: 123.4 },
    { type: 'leave' },
  ])('accepts $type', (m) => {
    expect(readClientMessage(JSON.stringify(m))).toEqual(m);
  });

  it.each([
    ['not JSON', 'hello'],
    ['empty', ''],
    ['null', 'null'],
    ['a list', '[]'],
    ['a number', '7'],
    ['no type', '{}'],
    ['an unknown type', '{"type":"admin"}'],
    ['a type that exists on every object', '{"type":"constructor"}'],
    ['a missing version', '{"type":"create"}'],
    ['a room code that is too short', '{"type":"join","v":1,"room":"K7M2Q"}'],
    ['a room code with look-alike letters', '{"type":"join","v":1,"room":"K7M2O0"}'],
    ['a room code in a list', '{"type":"join","v":1,"room":["K7M2QX"]}'],
    ['a token of the wrong length', '{"type":"resume","v":1,"room":"K7M2QX","token":"abc"}'],
    ['a position with a number missing', '{"type":"pos","s":[1,2,3]}'],
    ['a position with an extra number', '{"type":"pos","s":[1,2,3,3,5]}'],
    ['a position with text', '{"type":"pos","s":[1,"2",3,3]}'],
    ['a fraction', '{"type":"pos","s":[1.5,2,3,3]}'],
    ['infinity', '{"type":"pos","s":[1e999,2,3,3]}'],
    ['a negative time', '{"type":"pos","s":[-1,2,3,3]}'],
    ['a position far outside the level', '{"type":"pos","s":[1,99999,3,3]}'],
    ['a pose that does not exist', `{"type":"pos","s":[1,2,3,${POSES.length * 2}]}`],
    ['a ping without a time', '{"type":"ping"}'],
  ])('refuses %s', (_name, raw) => {
    expect(readClientMessage(raw)).toBeUndefined();
  });

  it('drops extra fields', () => {
    expect(readClientMessage('{"type":"ready","isAdmin":true}')).toEqual({ type: 'ready' });
  });
});

it('packing and unpacking a snapshot gives back the same thing', () => {
  for (const pose of POSES)
    for (const facing of [1, -1] as const) {
      const s = { t: 50, x: 10, y: 20, facing, pose };
      expect(unpack(pack(s))).toEqual(s);
    }
});
