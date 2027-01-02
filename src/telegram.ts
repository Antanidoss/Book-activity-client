import { createContext } from 'react';

export const TelegramRequest = createContext<string | undefined>(undefined);
export const TelegramChecking = createContext<((busy: boolean) => void) | undefined>(undefined);

type WebApp = {
  openLink?(url: string): void;
  initData: string;
  colorScheme: 'dark' | 'light';
  ready(): void;
  expand(): void;
  platform?: string;
  isFullscreen?: boolean;
  isVersionAtLeast?(version: string): boolean;
  requestFullscreen?(): void;
  disableVerticalSwipes?(): void;
  onEvent?(event: 'activated', callback: () => void): void;
  offEvent?(event: 'activated', callback: () => void): void;
  openTelegramLink?(url: string): void;
  shareToStory?(mediaUrl: string): void;
  requestWriteAccess?(callback: (allowed: boolean) => void): void;
  BackButton?: {
    show(): void;
    hide(): void;
    onClick(callback: () => void): void;
    offClick(callback: () => void): void;
  };
};

declare global {
  interface Window {
    Telegram?: { WebApp?: WebApp };
  }
}

let reloadedApp: WebApp | undefined;

export function getTelegram() {
  const app = window.Telegram?.WebApp;

  return app?.initData || app === reloadedApp ? app : undefined;
}

export function onTelegramResume(app: WebApp, check: () => Promise<void>) {
  let timer: number | undefined;
  let running = false;
  let queued = false;
  let active = true;

  const run = async () => {
    window.clearTimeout(timer);
    if (!active || document.hidden) return;
    if (running) {
      queued = true;

      return;
    }

    running = true;
    try {
      do {
        queued = false;
        await check();
      } while (active && queued && !document.hidden);
    } finally {
      running = false;
    }
  };

  const resume = () => {
    // One return can trigger several events in different orders across WebViews.
    window.clearTimeout(timer);
    if (!document.hidden) timer = window.setTimeout(run, 150);
  };

  const onShow = (event: PageTransitionEvent) => {
    if (event.persisted) resume();
  };

  app.onEvent?.('activated', resume);
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('focus', resume);
  window.addEventListener('pageshow', onShow);

  const dispose = () => {
    if (!active) return;
    active = false;
    window.clearTimeout(timer);
    app.offEvent?.('activated', resume);
    document.removeEventListener('visibilitychange', resume);
    window.removeEventListener('focus', resume);
    window.removeEventListener('pageshow', onShow);
  };

  return { run, dispose };
}

export type SharedItem = 'book' | 'post' | 'profile';
export const botUrl = 'https://t.me/BookActivityBot';

export function shareUrl(kind: SharedItem, id: string) {
  const url = botUrl + '?startapp=' + kind + '_' + id;

  return 'https://t.me/share/url?' + new URLSearchParams({ url });
}

export function telegramPath(start: string | null) {
  if (start === 'settings') return '/settings';
  if (start === 'feed') return '/feed';
  if (start === 'reading') return '/activeBooks';

  const match = /^(book|post|profile)_([a-fA-F\d]{8}-(?:[a-fA-F\d]{4}-){3}[a-fA-F\d]{12})$/.exec(
    start ?? '',
  );
  if (!match) return;

  const [, kind, id] = match;

  if (kind === 'post') return '/post/' + id;
  if (kind === 'profile') return '/profile?userId=' + id;

  return '/book?bookId=' + id;
}

export async function initializeTelegram() {
  const params = new URLSearchParams(location.hash.slice(1));
  const launch = params.has('tgWebAppData');
  if (!launch) {
    if (!history.state?.telegramLaunch) return;
    if (!history.state.telegramReaderId) throw new Error('Reopen Telegram Mini App');
  }

  if (!window.Telegram?.WebApp) {
    await new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://telegram.org/js/telegram-web-app.js';
      const timer = window.setTimeout(reject, 15000);

      script.onload = () => {
        window.clearTimeout(timer);
        resolve();
      };

      script.onerror = reject;
      document.head.appendChild(script);
    });
  }

  const app = window.Telegram?.WebApp;
  if (!app || (launch && !app.initData)) throw new Error('Telegram launch data missing');

  if (launch) {
    try {
      // Keep SDK capabilities across reloads without caching signed launch data.
      sessionStorage.removeItem('__telegram__initParams');
      const tgWebAppVersion = params.get('tgWebAppVersion');
      const tgWebAppPlatform = params.get('tgWebAppPlatform');
      if (tgWebAppVersion && tgWebAppPlatform) {
        sessionStorage.setItem(
          '__telegram__initParams',
          JSON.stringify({ tgWebAppVersion, tgWebAppPlatform }),
        );
      }
    } catch {
      // WebView storage can be unavailable.
    }

    const path = telegramPath(new URLSearchParams(app.initData).get('start_param'));
    history.replaceState({ telegramLaunch: true }, '', path ?? '/books');
  } else {
    reloadedApp = app;
  }

  app.expand();
  app.disableVerticalSwipes?.();
  if (
    (app.platform === 'tdesktop' || app.platform === 'macos') &&
    !app.isFullscreen &&
    app.isVersionAtLeast?.('8.0')
  ) {
    try {
      app.requestFullscreen?.();
    } catch {
      // A rejected fullscreen request must not prevent the Mini App from opening.
    }
  }

  app.ready();
}
