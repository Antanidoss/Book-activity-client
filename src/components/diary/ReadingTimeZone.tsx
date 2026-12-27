import { SERVER_ADDRESS } from 'api/instanceAxios';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';
import { getSessionGeneration } from '../../session';

// Only zone-dependent reads wait for the first sync. An empty value uses the server's saved zone.
const ReadingTimeZone = createContext<string | undefined>('');

export function useReadingTimeZone(isOwner = true) {
  const zone = useContext(ReadingTimeZone);

  return isOwner ? zone : '';
}

function deviceZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

export function ReadingTimeZoneProvider({
  children,
  enabled = true,
}: {
  children: ReactNode;
  enabled?: boolean;
}) {
  const [zone, setZone] = useState<string>();

  useEffect(() => {
    if (!enabled) return;
    const generation = getSessionGeneration();
    const controller = new AbortController();
    let saved = '';
    let desired = '';
    let saving = false;

    async function sync() {
      desired = deviceZone();
      if (saving || generation !== getSessionGeneration()) return;
      if (!desired || desired === saved) {
        setZone(saved);

        return;
      }

      saving = true;
      setZone(undefined);
      // Serialize focus changes so an older request cannot finish after the latest one.
      while (desired && desired !== saved) {
        const current = desired;
        try {
          const response = await fetch((SERVER_ADDRESS ?? '') + '/api/diary/time-zone', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(current),
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(3000)]),
          });
          saved = response.ok ? current : '';
        } catch {
          saved = '';
        }

        if (controller.signal.aborted || generation !== getSessionGeneration()) return;
        if (desired === current) break;
      }

      saving = false;
      setZone(saved);
    }

    void sync();
    window.addEventListener('focus', sync);

    return () => {
      controller.abort();
      window.removeEventListener('focus', sync);
    };
  }, [enabled]);

  return (
    <ReadingTimeZone.Provider value={enabled ? zone : ''}>{children}</ReadingTimeZone.Provider>
  );
}
