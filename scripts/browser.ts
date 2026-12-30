import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';

// Opens the game in a real browser window and controls it from Node: press keys, run code in
// the page, take screenshots. It talks to the browser's own debugging port, so there's nothing
// extra to install. Used by the measuring scripts, never by the game.

/**
 * Only Playwright's own test browser, which is separate from the ones people use and has no
 * account in it. Never Edge or Chrome: even with an empty profile, Edge can sign itself in.
 */
function testBrowser(): string {
  const home = homedir();
  const folder = process.env.PLAYWRIGHT_BROWSERS_PATH ?? { win32: join(home, 'AppData/Local/ms-playwright'), darwin: join(home, 'Library/Caches/ms-playwright') }[process.platform as string] ?? join(home, '.cache/ms-playwright');
  const versions = existsSync(folder) ? readdirSync(folder).filter((name) => /^chromium-\d+$/.test(name)).sort().reverse() : [];
  const places = ['chrome-win64/chrome.exe', 'chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'];
  const exe = versions.flatMap((v) => places.map((p) => join(folder, v, p))).find((path) => existsSync(path));
  if (!exe) throw new Error('No test browser found. Install it with: npx playwright install chromium');
  return exe;
}

export const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

const KEYS = { ArrowLeft: 37, ArrowRight: 39, Space: 32, Enter: 13, Escape: 27, KeyJ: 74, KeyR: 82, F3: 114 } as const;
export type KeyName = keyof typeof KEYS;

export interface OpenOptions {
  /** Window size in CSS pixels. Left out: maximized. */
  size?: [number, number];
  /** Pretend the screen has this many real pixels per CSS pixel. Left out: the real one. */
  pixelRatio?: number;
  /** Turn off vsync, so frames come as fast as the computer can make them. */
  unlimited?: boolean;
  /** Runs in the page before anything else. */
  before?: string;
}

export async function openPage(url: string, { size, pixelRatio, unlimited, before }: OpenOptions = {}) {
  const exe = testBrowser();
  const profile = mkdtempSync(join(tmpdir(), 'ronin-browser-')); // a new, empty one, deleted when the window closes
  const args = [
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions',
    '--disable-sync', '--allow-browser-signin=false', '--guest', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', size ? `--window-size=${size.join(',')}` : '--start-maximized',
    ...(unlimited ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []),
    'about:blank',
  ];
  const child = spawn(exe, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const deleteProfile = () => {
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch {
      console.warn(`Could not delete the temporary browser profile: ${profile}`);
    }
  };
  // Even if the script crashes, leave no window and no profile behind.
  process.once('exit', () => (child.kill(), deleteProfile()));
  const port = await new Promise<string>((found, failed) => {
    let said = '';
    child.stderr.on('data', (d: Buffer) => {
      said += d;
      const m = /DevTools listening on ws:\/\/[^:]+:(\d+)/.exec(said);
      if (m) found(m[1]);
    });
    child.once('exit', () => failed(new Error(`The browser closed at once.\n${said}`)));
  });
  const pages = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as { type: string; webSocketDebuggerUrl: string }[];
  const ws = new WebSocket(pages.find((p) => p.type === 'page')!.webSocketDebuggerUrl);
  await new Promise((open) => ws.once('open', open));

  let id = 0;
  const waiting = new Map<number, (m: { result?: any; error?: { message: string } }) => void>();
  ws.on('message', (data) => {
    const m = JSON.parse(String(data));
    waiting.get(m.id)?.(m);
    waiting.delete(m.id);
  });
  const send = (method: string, params: object = {}) =>
    new Promise<any>((done, failed) => {
      waiting.set(++id, (m) => (m.error ? failed(new Error(`${method}: ${m.error.message}`)) : done(m.result)));
      ws.send(JSON.stringify({ id, method, params }));
    });

  /** Run code in the page and get its value back. It can be a promise. */
  async function run<T>(code: string): Promise<T> {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value as T;
  }
  const key = (type: 'keyDown' | 'keyUp', name: KeyName) =>
    send('Input.dispatchKeyEvent', { type, code: name, key: name === 'Space' ? ' ' : name.replace('Key', '').toLowerCase(), windowsVirtualKeyCode: KEYS[name] });

  await send('Page.enable');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }); // keep going while you do something else
  if (size && pixelRatio) await send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: pixelRatio, mobile: false });
  if (before) await send('Page.addScriptToEvaluateOnNewDocument', { source: before });
  await send('Page.navigate', { url });

  return {
    run,
    send,
    down: (name: KeyName) => key('keyDown', name),
    up: (name: KeyName) => key('keyUp', name),
    async tap(name: KeyName, ms = 60) {
      await key('keyDown', name);
      await sleep(ms);
      await key('keyUp', name);
    },
    async until(condition: string, timeout = 20_000) {
      const end = Date.now() + timeout;
      while (!(await run<boolean>(`!!(${condition})`).catch(() => false))) {
        if (Date.now() > end) throw new Error(`Gave up waiting for: ${condition}`);
        await sleep(50);
      }
    },
    async screenshot(): Promise<Buffer> {
      return Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
    },
    async close() {
      const gone = new Promise((done) => child.once('exit', done));
      await send('Browser.close').catch(() => {});
      ws.close();
      await Promise.race([gone, sleep(3000)]);
      deleteProfile();
    },
  };
}
export type Page = Awaited<ReturnType<typeof openPage>>;
