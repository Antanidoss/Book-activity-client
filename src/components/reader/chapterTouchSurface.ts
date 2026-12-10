// WebKit suppresses event callbacks inside script-disabled EPUB frames. Keep the
// frame sandboxed and receive touch input on its scrollable view in the reader.
export function installChapterTouchSurface(
  doc: Document,
  select: () => void,
  clear: () => void,
  openLink: (href: string) => void,
) {
  const frame = doc.defaultView?.frameElement;
  if (!frame || !(navigator.maxTouchPoints || 'ontouchstart' in window)) return;
  const probe = new Event('reader-input-check', { cancelable: true });
  const acknowledge = (event: Event) => event.preventDefault();
  doc.addEventListener(probe.type, acknowledge);
  const needsSurface = doc.dispatchEvent(probe);
  doc.removeEventListener(probe.type, acknowledge);
  if (!needsSurface) return;

  const surface = document.createElement('div');
  surface.className = 'reader-chapter-touch';
  surface.setAttribute('aria-hidden', 'true');
  const view = frame.parentElement;
  if (!view) return;
  frame.after(surface);

  let start: { x: number; y: number } | null = null;
  let hold: ReturnType<typeof setTimeout> | undefined;
  const stopHold = () => clearTimeout(hold);
  // EPUB.js can recycle a view after removing just its iframe.
  const removed = new MutationObserver(() => {
    if (frame.parentElement === view) return;
    removed.disconnect();
    stopHold();
    surface.remove();
  });
  removed.observe(view, { childList: true });
  const localPoint = (x: number, y: number) => {
    const rect = frame.getBoundingClientRect();

    return { x: x - rect.left, y: y - rect.top };
  };

  surface.addEventListener(
    'touchstart',
    (event) => {
      stopHold();
      start = null;
      if (event.touches.length !== 1) return;
      const { clientX, clientY } = event.touches[0];
      start = { x: clientX, y: clientY };
      clear();
      hold = setTimeout(() => {
        if (!frame.isConnected) return;
        const point = localPoint(clientX, clientY);
        const range = doc.caretRangeFromPoint(point.x, point.y);
        const selection = doc.getSelection();
        if (!range || !selection || range.startContainer.nodeType !== Node.TEXT_NODE) return;
        selection.removeAllRanges();
        selection.addRange(range);
        selection.modify('move', 'backward', 'word');
        selection.modify('extend', 'forward', 'word');
        if (!selection.toString().trim()) return;
        select();
        // Allow native selection handles to receive subsequent touches.
        surface.hidden = true;
        let lastText = selection.toString();
        const watch = setInterval(() => {
          const text = selection.toString();
          if (!frame.isConnected || !text.trim()) {
            clearInterval(watch);
            surface.hidden = false;
            if (frame.isConnected) clear();
          } else if (text !== lastText) {
            lastText = text;
            select();
          }
        }, 150);
      }, 500);
    },
    { passive: true },
  );
  surface.addEventListener(
    'touchmove',
    (event) => {
      const point = event.touches[0];
      if (!start || !point || Math.hypot(point.clientX - start.x, point.clientY - start.y) > 12) {
        stopHold();
        start = null;
      }
    },
    { passive: true },
  );
  surface.addEventListener('touchcancel', stopHold);
  surface.addEventListener('touchend', (event) => {
    stopHold();
    if (surface.hidden) {
      event.stopPropagation();

      return;
    }

    if (!start) return;
    const point = localPoint(start.x, start.y);
    start = null;
    const href = doc.elementFromPoint(point.x, point.y)?.closest('a[href]')?.getAttribute('href');
    if (href) {
      event.stopPropagation();
      openLink(href);
    }
  });
}
