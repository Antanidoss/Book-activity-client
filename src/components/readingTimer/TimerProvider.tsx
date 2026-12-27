import { freshMs, refreshOnFocus } from 'components/common/refreshOnFocus';
import { message } from 'antd';
import { instanceAxios } from 'api';
import { translate } from 'app/language';
import { createContext, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

export const base = '/api/reader/timer';
export const changed = 'reading-timer-changed';

type Snapshot = {
  id: string;
  version: number;
  activeBookId: string;
  title: string;
  elapsedSeconds: number;
  paused: boolean;
  startProgress: number;
  progress: number;
  paperPageCount: number | null;
  bookUpdatedAt: string;
};

export type Session = Snapshot & { received: number };
export type Page = { currentPage: number; expectedUpdate: string };
export type TimerControls = {
  busy: boolean;
  update: (path: string, page?: Page) => Promise<boolean>;
};

export const Timer = createContext<(TimerControls & { session: Session | null }) | null>(null);

export function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const parts = [minutes % 60, seconds % 60];
  if (minutes >= 60) parts.unshift(Math.floor(minutes / 60));

  return parts.map((value) => String(value).padStart(2, '0')).join(':');
}

function summary(session: Snapshot) {
  const { elapsedSeconds, progress, startProgress, paperPageCount } = session;
  const time = translate('Reading time') + ' ' + duration(elapsedSeconds);
  const delta = (progress - startProgress) * (paperPageCount ?? 100);
  if (delta === 0) return time + ' · ' + translate('Reading progress has not changed.');
  if (delta < 0 || !elapsedSeconds) return time;
  const pace = ((delta * 3600) / elapsedSeconds).toLocaleString('ru', { maximumFractionDigits: 1 });

  return `${time} · ${translate('Pace')} ${pace} ${translate(paperPageCount ? 'pages/h' : '%/h')}`;
}

export function TimerProvider({
  children,
  enabled = true,
}: {
  children: ReactNode;
  enabled?: boolean;
}) {
  const [session, setSession] = useState<Session | null>();
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const nextRefresh = useRef(0);
  const load = useCallback(async () => {
    const request = ++generation.current;
    nextRefresh.current = Infinity;
    try {
      const { data } = await instanceAxios.get<Snapshot>(base);
      if (generation.current !== request) return;
      nextRefresh.current = Date.now() + freshMs;
      setSession(data ? { ...data, received: Date.now() } : null);
    } catch {
      if (generation.current !== request) return;
      nextRefresh.current = 0;
      setSession((previous) => previous ?? null);
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    if (Date.now() >= nextRefresh.current) void load();
    const onStorage = (event: StorageEvent) => {
      if (event.key !== changed) return;
      void load();
      if (event.newValue?.startsWith('finish:')) window.dispatchEvent(new Event('reading-updated'));
    };

    window.addEventListener('storage', onStorage);
    const stop = refreshOnFocus(() => nextRefresh.current, load);
    window.addEventListener('paper-progress-changed', load);

    return () => {
      window.removeEventListener('storage', onStorage);
      stop();
      window.removeEventListener('paper-progress-changed', load);
    };
  }, [load, enabled]);

  const update = async (path: string, page?: Page) => {
    setBusy(true);
    try {
      const { data } = await instanceAxios.post<Snapshot>(`${base}/${path}`, null, {
        params: session ? { version: session.version, ...page } : undefined,
      });
      generation.current++;
      nextRefresh.current = Date.now() + freshMs;
      const finished = path.endsWith('/finish');
      setSession(!finished && data ? { ...data, received: Date.now() } : null);
      if (finished) {
        window.dispatchEvent(new Event('reading-updated'));
        message.success(summary(data));
      }

      try {
        localStorage.setItem(changed, (finished ? 'finish:' : '') + crypto.randomUUID());
      } catch {
        // Focus still refreshes the timer when storage is unavailable.
      }

      return true;
    } catch {
      await load();

      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Timer.Provider value={session === undefined ? null : { session, busy, update }}>
      {children}
    </Timer.Provider>
  );
}
