export const freshMs = 10_000;

// A quick return from another tab can follow a write that sent no storage event.
export function refreshOnFocus(freshUntil: () => number, refresh: () => void) {
  let away = false;
  let timer: number | undefined;
  const blur = () => {
    away = true;
    window.clearTimeout(timer);
  };

  const focus = () => {
    const delay = freshUntil() - Date.now();
    if (delay <= 0) {
      window.clearTimeout(timer);
      refresh();
    } else if (away) {
      timer = window.setTimeout(
        () => {
          // A request already running at focus may return data from before the tab switch.
          if (delay === Infinity || Date.now() >= freshUntil()) refresh();
        },
        Math.min(freshMs, delay),
      );
    }

    away = false;
  };

  window.addEventListener('blur', blur);
  window.addEventListener('focus', focus);

  return () => {
    window.clearTimeout(timer);
    window.removeEventListener('blur', blur);
    window.removeEventListener('focus', focus);
  };
}
