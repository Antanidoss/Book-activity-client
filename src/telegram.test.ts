// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import {
  initializeTelegram,
  telegramPath,
  shareUrl,
  getTelegram,
  onTelegramResume,
} from './telegram';

const id = '34f471cf-5054-4e6e-918b-3feab83bddd8';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  sessionStorage.clear();
  history.replaceState(null, '', '/');
});

it('does not turn an unfinished Telegram launch into an ordinary guest on reload', async () => {
  vi.stubGlobal('Telegram', { WebApp: { initData: 'secret', ready() {}, expand() {} } });
  history.replaceState(null, '', '/#tgWebAppData=secret');
  await initializeTelegram();
  vi.unstubAllGlobals();
  expect(JSON.stringify(sessionStorage)).not.toContain('secret');
  await expect(initializeTelegram()).rejects.toThrow();
});

it('keeps the current route and SDK capabilities on reload without caching the signature', async () => {
  mockLaunch('ios');
  history.replaceState(null, '', '/#tgWebAppData=payload&tgWebAppVersion=8.0&tgWebAppPlatform=ios');
  await initializeTelegram();
  expect(JSON.parse(sessionStorage.getItem('__telegram__initParams')!)).toEqual({
    tgWebAppVersion: '8.0',
    tgWebAppPlatform: 'ios',
  });

  history.replaceState(
    { telegramLaunch: true, telegramReaderId: id, idx: 2 },
    '',
    '/book?bookId=' + id,
  );
  const app = { initData: '', ready: vi.fn(), expand: vi.fn() };
  vi.stubGlobal('Telegram', { WebApp: app });
  await initializeTelegram();
  expect(getTelegram()).toBe(app);
  expect(location.pathname + location.search).toBe('/book?bookId=' + id);
  expect(history.state.idx).toBe(2);
  expect(app.ready).toHaveBeenCalledOnce();
});

it('coalesces another foreground transition while checking the first return', async () => {
  vi.useFakeTimers();
  let finish!: () => void;
  const check = vi.fn().mockImplementationOnce(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  vi.stubGlobal('Telegram', { WebApp: { initData: 'launch' } });
  const subscription = onTelegramResume(getTelegram()!, check);
  try {
    window.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(300);
    window.dispatchEvent(new Event('focus'));
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(300);
    expect(check).toHaveBeenCalledOnce();
    finish();
    await vi.advanceTimersByTimeAsync(300);
    expect(check).toHaveBeenCalledTimes(2);
  } finally {
    subscription.dispose();
  }
});

it.each([
  ['book', '/book?bookId=' + id],
  ['post', '/post/' + id],
  ['profile', '/profile?userId=' + id],
] as const)('shares only a public %s ID and reopens the right screen', (kind, path) => {
  const link = new URL(shareUrl(kind, id));
  const miniApp = new URL(link.searchParams.get('url')!);

  expect(miniApp.origin + miniApp.pathname).toBe('https://t.me/BookActivityBot');
  expect(telegramPath(miniApp.searchParams.get('startapp'))).toBe(path);
});

it('allows only known destinations', () => {
  expect(telegramPath('settings')).toBe('/settings');
  expect(telegramPath('feed')).toBe('/feed');
  expect(telegramPath('reading')).toBe('/activeBooks');
  expect(telegramPath('book_' + id + '?token=secret')).toBeUndefined();
  expect(telegramPath('https://example.org')).toBeUndefined();
  expect(telegramPath('constructor')).toBeUndefined();
});

it('keeps a normal browser and its anchor untouched', async () => {
  history.replaceState(null, '', '/profile#reader-dna');
  await initializeTelegram();
  expect(getTelegram()).toBeUndefined();
  expect(location.hash).toBe('#reader-dna');
});

function mockLaunch(platform: string, version = 8, isFullscreen = false) {
  const app = {
    initData: 'payload',
    platform,
    isFullscreen,
    isVersionAtLeast: (minimum: string) => version >= Number(minimum),
    requestFullscreen: vi.fn(),
    ready: vi.fn(),
    expand: vi.fn(),
  };
  vi.stubGlobal('Telegram', { WebApp: app });
  history.replaceState(null, '', '/#tgWebAppData=payload');

  return app;
}

it.each(['tdesktop', 'macos'])('requests fullscreen on launch in %s', async (platform) => {
  const app = mockLaunch(platform);
  await initializeTelegram();
  expect(app.requestFullscreen).toHaveBeenCalledOnce();
  expect(app.ready).toHaveBeenCalledOnce();
});

it.each([
  ['ios', 8, false],
  ['android', 8, false],
  ['weba', 8, false],
  ['tdesktop', 7.9, false],
  ['macos', 8, true],
] as const)(
  'skips fullscreen on %s (API %s, fullscreen %s)',
  async (platform, version, fullscreen) => {
    const app = mockLaunch(platform, version, fullscreen);
    await initializeTelegram();
    expect(app.requestFullscreen).not.toHaveBeenCalled();
    expect(app.expand).toHaveBeenCalledOnce();
    expect(app.ready).toHaveBeenCalledOnce();
  },
);

it('still opens the Mini App if the desktop client rejects fullscreen', async () => {
  const app = mockLaunch('tdesktop');
  app.requestFullscreen.mockImplementation(() => {
    throw new Error('UNSUPPORTED');
  });
  await initializeTelegram();
  expect(app.requestFullscreen).toHaveBeenCalledOnce();
  expect(app.ready).toHaveBeenCalledOnce();
});

it('disables swipe-to-minimize when scrolling inside the Mini App', async () => {
  const disableVerticalSwipes = vi.fn();
  vi.stubGlobal('Telegram', {
    WebApp: { initData: 'payload', ready: vi.fn(), expand: vi.fn(), disableVerticalSwipes },
  });
  history.replaceState(null, '', '/#tgWebAppData=payload');

  await initializeTelegram();

  expect(disableVerticalSwipes).toHaveBeenCalledOnce();
});

it('opens a shared book before mounting the router and removes the launch payload', async () => {
  const app = { initData: 'start_param=book_' + id, ready: vi.fn(), expand: vi.fn() };
  vi.stubGlobal('Telegram', { WebApp: app });
  history.replaceState(null, '', '/?tgWebAppStartParam=reading#tgWebAppData=payload');
  sessionStorage.setItem('__telegram__initParams', 'payload');
  await initializeTelegram();
  expect(location.pathname + location.search + location.hash).toBe('/book?bookId=' + id);
  expect(sessionStorage.getItem('__telegram__initParams')).toBeNull();
  expect(app.ready).toHaveBeenCalledOnce();
  expect(app.expand).toHaveBeenCalledOnce();
});
