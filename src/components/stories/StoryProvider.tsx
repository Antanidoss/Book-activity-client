import { useCallback, createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { instanceAxios } from 'api/instanceAxios';
import styles from './Stories.module.css';

export type StorySummary = {
  id: string;
  title: string;
  theme: number;
  seen: boolean;
};
export const StoriesContext = createContext<{
  guest: boolean;
  stories: StorySummary[];
  markSeen: (id: string) => void;
  seen: ReadonlySet<string>;
}>({ guest: true, stories: [], markSeen: () => {}, seen: new Set() });

export function StoryProvider({
  enabled,
  guest,
  children,
}: {
  enabled: boolean;
  guest: boolean;
  children: ReactNode;
}) {
  const [stories, setStories] = useState<StorySummary[]>([]);
  const [seen, setSeen] = useState(new Set<string>());
  useEffect(() => {
    setStories([]);
    setSeen(new Set());
    if (!enabled) return;

    const controller = new AbortController();
    let busy = false;
    const refresh = async () => {
      if (document.hidden || busy) return;
      busy = true;
      try {
        const { data } = await instanceAxios.get<StorySummary[]>('/api/stories', {
          signal: controller.signal,
          timeout: 15000,
        });
        if (!controller.signal.aborted && Array.isArray(data)) {
          setStories(data);
        }
      } catch {
        // The feed remains usable when the optional story list is unavailable.
      } finally {
        busy = false;
      }
    };

    void refresh();
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);

    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [enabled, guest]);
  const markSeen = useCallback(
    (id: string) => setSeen((previous) => new Set(previous).add(id)),
    [],
  );

  return (
    <StoriesContext.Provider value={{ guest, stories: enabled ? stories : [], markSeen, seen }}>
      {children}
    </StoriesContext.Provider>
  );
}

export function FeedLabel() {
  const { stories, seen } = useContext(StoriesContext);

  return (
    <span>
      Лента
      {stories.some((item) => !item.seen && !seen.has(item.id)) && (
        <span role="img" className={styles.dot} aria-label="Есть новые истории" />
      )}
    </span>
  );
}
