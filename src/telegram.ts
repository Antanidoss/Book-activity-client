import { createContext } from 'react';

export const TelegramRequest = createContext<string | undefined>(undefined);

type WebApp = {
  openLink?(url: string): void;
  initData: string;
  colorScheme: 'dark' | 'light';
  ready(): void;
  expand(): void;
  disableVerticalSwipes?(): void;
  openTelegramLink?(url: string): void;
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

export function getTelegram() {
  const app = window.Telegram?.WebApp;

  return app?.initData ? app : undefined;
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
  if (!new URLSearchParams(location.hash.slice(1)).has('tgWebAppData')) return;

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

  const app = getTelegram();
  if (!app) throw new Error('Telegram launch data missing');

  try {
    // The SDK caches the signed launch even after logout. Keep it in memory only.
    sessionStorage.removeItem('__telegram__initParams');
  } catch {
    // WebView storage can be unavailable.
  }

  const path = telegramPath(new URLSearchParams(app.initData).get('start_param'));
  history.replaceState(null, '', path ?? '/books');
  app.expand();
  app.disableVerticalSwipes?.();
  app.ready();
}
