export const SESSION_ENDED = 'session-ended';
export const SESSION_CHANGED = 'book-activity-session-changed';
export const SESSION_RECHECK = 'session-recheck';

let sessionGeneration = 0;
export const getSessionGeneration = () => sessionGeneration;
export const recheckSession = () => window.dispatchEvent(new Event(SESSION_RECHECK));
export const advanceSessionGeneration = () => {
  sessionGeneration += 1;
};

export const endSession = () => {
  advanceSessionGeneration();
  window.dispatchEvent(new Event(SESSION_ENDED));
};

// Store only a change signal, never credentials, so other tabs recheck their cookie session.
export const notifyOtherTabs = () => {
  advanceSessionGeneration();
  try {
    localStorage.setItem(SESSION_CHANGED, crypto.randomUUID());
  } catch {
    /* Cross-tab notifications are optional when browser storage is disabled. */
  }
};
