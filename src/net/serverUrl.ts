/**
 * Where the race server is, or undefined if there isn't one, which hides racing completely.
 * On your own computer it's the server from `npm run server`. The published game gets
 * its address from VITE_RACE_SERVER, which is set in .github/workflows/deploy.yml.
 */
export function raceServerUrl(): string | undefined {
  if (location.hostname === 'localhost') {
    // Only here can the link choose another server. That's for testing through the lag simulator.
    const port = new URLSearchParams(location.search).get('serverPort');
    return `ws://localhost:${port && /^\d{2,5}$/.test(port) ? port : 8787}`;
  }
  return import.meta.env.VITE_RACE_SERVER || undefined;
}

/** The room in the page's address, if someone opened a race link. */
export const roomFromLink = (): string | undefined => new URLSearchParams(location.search).get('room')?.toUpperCase() || undefined;

/** Put the room in the page's address, or take it out, without reloading. */
export function showRoomInAddress(room: string | undefined): void {
  const url = new URL(location.href);
  if (room) url.searchParams.set('room', room);
  else url.searchParams.delete('room');
  history.replaceState(null, '', url);
}
