import { ROUT_PAGE_NAME } from 'common';

type Action = 'wanted' | 'read';
type PendingAction = { bookId: string; action: Action; hash: string };
const storageKey = 'book-activity.pending-book-action';
let memoryFallback: PendingAction | null = null;

export function bookActionReturnTo(bookId: string, action: Action) {
  const path = `${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${encodeURIComponent(bookId)}`;
  const hash = `#resume-${crypto.getRandomValues(new Uint32Array(4)).join('-')}`;
  const pending = { bookId, action, hash };
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(pending));
    memoryFallback = null;
  } catch {
    memoryFallback = pending;
  }

  return path + hash;
}

// A shared book URL alone must never modify the reader's shelf.
export function pendingBookAction(bookId: string, action: Action, hash: string) {
  if (!hash?.startsWith('#resume-')) return false;
  let pending = memoryFallback;
  if (!pending) {
    try {
      pending = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null');
    } catch {
      return false;
    }
  }

  return pending?.bookId === bookId && pending.action === action && pending.hash === hash;
}

export function takeBookAction(bookId: string, action: Action, hash: string) {
  if (!pendingBookAction(bookId, action, hash)) return false;
  if (memoryFallback) memoryFallback = null;
  else sessionStorage.removeItem(storageKey);

  return true;
}
