/**
 * Works out the server's clock from pings. A reply says what the server's clock read; we
 * assume it was read halfway through the round trip. The quickest recent round trip is
 * trusted most, because slow ones were probably stuck in traffic in one direction only.
 */
export class ServerClock {
  private samples: { roundTrip: number; offset: number }[] = [];
  private race: { startAt: number; offset: number } | undefined;

  learn(sentAt: number, serverTime: number, receivedAt: number): void {
    const roundTrip = receivedAt - sentAt;
    this.samples.push({ roundTrip, offset: serverTime - (sentAt + receivedAt) / 2 });
    if (this.samples.length > 10) this.samples.shift();
  }

  /** False until the first reply, when we don't know the server's time at all. */
  get matched(): boolean {
    return this.samples.length > 0;
  }

  /** Latest ping in ms, for showing on screen. */
  get ping(): number | undefined {
    return this.samples[this.samples.length - 1]?.roundTrip;
  }

  /** Time since a moment on the server's clock. Negative means it hasn't happened yet. */
  since(startAt: number, localNow = performance.now()): number {
    // Once a race is running its offset is fixed, so the race timer can never jump.
    if (this.race?.startAt === startAt) return localNow + this.race.offset - startAt;
    const best = this.samples.reduce((a, b) => (b.roundTrip < a.roundTrip ? b : a), { roundTrip: Infinity, offset: 0 });
    const time = localNow + best.offset - startAt;
    if (time >= 0 && this.samples.length) this.race = { startAt, offset: best.offset };
    return time;
  }
}
