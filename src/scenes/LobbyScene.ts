import Phaser from 'phaser';
import { isRoomCode } from '../../shared/protocol';
import { sfx } from '../audio/sfx';
import { css, type ColorName } from '../config/palette';
import { useView, VIEW } from '../config/view';
import { RaceClient, type Problem } from '../net/raceClient';
import { raceServerUrl, roomFromLink, showRoomInAddress } from '../net/serverUrl';
import { panel } from '../ui/panel';
import { text } from '../ui/text';
import { formatTime } from '../util/time';
import { Background } from '../world/Background';

const PROBLEMS: Record<Problem, string> = {
  offline: "Can't reach the race server right now.",
  version: 'The game has been updated. Please refresh the page.',
  'not-found': "That room doesn't exist any more.",
  full: 'That room is full. A race is for two players.',
  busy: 'The server is full right now. Try again in a few minutes.',
  'bad-message': 'Something went wrong with the connection.',
  'too-fast': 'Something went wrong with the connection.',
  'lost-place': 'You were gone too long, so your place was given up.',
  replaced: 'This race was opened in another window.',
};
const LINES = 6;

/** Where two players meet before a race: make a room, share the link, both press Enter. */
export class LobbyScene extends Phaser.Scene {
  private background!: Background;
  private client?: RaceClient;
  private lines: Phaser.GameObjects.Text[] = [];
  private copied = false;

  constructor() {
    super('Lobby');
  }

  /** @param client a room you're already in, when coming back from a race */
  create({ client }: { client?: RaceClient }): void {
    const cx = VIEW.w / 2;
    useView(this);
    this.background = new Background(this);
    text(this, cx, 34, 'Race a friend', 'ink', 'title').setOrigin(0.5, 0);
    panel(this, cx - 300, 170, 600, 250);
    this.lines = Array.from({ length: LINES }, (_, i) => text(this, cx, 190 + i * 36, '').setOrigin(0.5, 0));

    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === 'Escape') this.exit();
      else if (e.code === 'Enter' || e.code === 'Space') this.confirm();
      else if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey) void this.copyLink();
    });
    if (client) this.use(client);
    else this.join(roomFromLink());
  }

  update(_time: number, delta: number): void {
    this.background.update(delta);
  }

  private join(room: string | undefined): void {
    const url = raceServerUrl();
    if (!url) return void this.scene.start('Menu');
    this.copied = false;
    if (room !== undefined && !isRoomCode(room)) return this.show([[PROBLEMS['not-found'], 'moon'], ['Enter  make a new room      Esc  menu', 'stoneLight']]);
    this.use(new RaceClient(url, room));
  }

  private use(client: RaceClient): void {
    this.copied = false;
    this.client = client;
    const stop = client.onChange(() => this.refresh());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
    this.refresh();
  }

  private refresh(): void {
    const { room, problem, reconnecting, waking, clock } = this.client!;
    if (problem) {
      return this.show([
        [PROBLEMS[problem], 'moon'],
        ['Single player still works.', 'moon'],
        ['', 'moon'],
        [`Enter  ${problem === 'offline' ? 'try again' : 'make a new room'}      Esc  menu`, 'stoneLight'],
      ]);
    }
    if (waking) {
      return this.show([
        ['Waking up the server...', 'gold'],
        ['It sleeps when nobody is racing.', 'moon'],
        ['This usually takes about a minute.', 'moon'],
        ['', 'moon'],
        ['Esc  menu', 'stoneLight'],
      ]);
    }
    if (!room || reconnecting || !clock.matched) return this.show([['Connecting...', 'moon'], ['', 'moon'], ['Esc  menu', 'stoneLight']]);
    showRoomInAddress(room.room);
    const finished = room.times[room.you];
    if (room.startAt !== null && !room.result) {
      // Only after refreshing the page once you've finished: nothing left to do but wait.
      if (finished !== null) return this.show([[`You finished in ${formatTime(finished)}`, 'gold'], ['Your friend is still climbing...', 'moon'], ['', 'moon'], ['Esc  leave', 'stoneLight']]);
      return void this.scene.start('Game', { race: this.client });
    }
    if (room.rival === 'none') {
      return this.show([
        [`Room ${room.room}`, 'gold'],
        ['Send this link to a friend:', 'moon'],
        [this.link(), 'gold'],
        [this.copied ? 'Copied!' : 'C  copy the link', 'moon'],
        ['Waiting for them to join...', 'moon'],
        ['Esc  leave', 'stoneLight'],
      ]);
    }
    if (room.rival === 'away') return this.show([[`Room ${room.room}`, 'gold'], ["Your friend's connection dropped.", 'moon'], ['Waiting for them to come back...', 'moon'], ['', 'moon'], ['Esc  leave', 'stoneLight']]);
    const mine = room.ready[room.you];
    const theirs = room.ready[room.you === 0 ? 1 : 0];
    this.show([
      [`Room ${room.room}`, 'gold'],
      ['Your friend is here!', 'moon'],
      [`You: ${mine ? 'ready' : 'not ready'}      Friend: ${theirs ? 'ready' : 'not ready'}`, 'moon'],
      ['', 'moon'],
      [mine ? 'Waiting for your friend...' : 'Press Enter when you are ready', mine ? 'moon' : 'gold'],
      ['Esc  leave', 'stoneLight'],
    ]);
  }

  private show(content: [string, ColorName][]): void {
    this.lines.forEach((line, i) => line.setText(content[i]?.[0] ?? '').setColor(css(content[i]?.[1] ?? 'moon')));
  }

  private confirm(): void {
    const room = this.client?.room;
    if (room) {
      if (room.rival === 'none' || room.ready[room.you]) return;
      this.client!.ready();
    } else if (this.client && !this.client.problem) return; // still connecting
    else {
      const retry = this.client?.problem === 'offline' ? roomFromLink() : undefined;
      if (!retry) showRoomInAddress(undefined);
      this.join(retry);
    }
    sfx.menuSelect();
  }

  private exit(): void {
    this.client?.leave();
    this.client = undefined;
    showRoomInAddress(undefined);
    this.scene.start('Menu');
  }

  private link(): string {
    return `${location.origin}${import.meta.env.BASE_URL}?room=${this.client?.room?.room}`;
  }

  private async copyLink(): Promise<void> {
    if (this.client?.room?.rival !== 'none') return;
    try {
      await navigator.clipboard.writeText(this.link());
      this.copied = true;
      this.refresh();
    } catch {
      /* not allowed: the link is on screen and in the address bar */
    }
  }
}
