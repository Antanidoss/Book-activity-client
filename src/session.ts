export const SESSION_ENDED = 'session-ended';
export const SESSION_CHANGED = 'book-activity-session-changed';

export const endSession = () => window.dispatchEvent(new Event(SESSION_ENDED));

// Store only a change signal, never credentials, so other tabs recheck their cookie session.
export const notifyOtherTabs = () => {
  try { localStorage.setItem(SESSION_CHANGED, crypto.randomUUID()); }
  catch { /* Cross-tab notifications are optional when browser storage is disabled. */ }
};
