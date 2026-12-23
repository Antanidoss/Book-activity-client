import type { ReaderPick } from 'query';

type History = {
  day: string;
  previous: string[];
  seen: string[];
  dismissed: string[];
  rotation: number;
};

function ids(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [];
}

export function readHistory(viewer: string, day: string): History {
  try {
    const saved = JSON.parse(localStorage.getItem('readerPicks:' + viewer) ?? '{}');
    const today = saved.day === day;

    return {
      day,
      previous: ids(today ? saved.previous : saved.seen),
      seen: today ? ids(saved.seen) : [],
      dismissed: ids(saved.dismissed),
      rotation:
        today && Number.isSafeInteger(saved.rotation) && saved.rotation >= 0 ? saved.rotation : 0,
    };
  } catch {
    return { day, previous: [], seen: [], dismissed: [], rotation: 0 };
  }
}

export function saveHistory(viewer: string, history: History) {
  try {
    localStorage.setItem('readerPicks:' + viewer, JSON.stringify(history));
  } catch {
    // Private browsing can disable storage. Keep the current selection in memory.
  }
}

export function rotatePicks(items: ReaderPick[], history: History, size: number) {
  const previous = new Set(history.previous);
  const seen = (item: ReaderPick) => Number(previous.has(item.reader.id));
  const ranked = [...items].sort((a, b) => seen(a) - seen(b));
  const step = items.length > size ? size : 1;
  const start = (history.rotation * step) % items.length;

  return ranked.slice(start).concat(ranked.slice(0, start));
}
