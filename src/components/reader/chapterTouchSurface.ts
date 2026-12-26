// WebKit suppresses event callbacks inside script-disabled EPUB frames. Keep the
// frame sandboxed and receive touch input on its scrollable view in the reader.
export function installChapterTouchSurface(
  doc: Document,
  select: () => void,
  clear: () => void,
  openLink: (href: string) => void,
) {
  const frame = doc.defaultView?.frameElement;
  if (
    !(frame instanceof HTMLIFrameElement) ||
    !(navigator.maxTouchPoints || 'ontouchstart' in window)
  )
    return;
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

  // iOS may not paint a programmatic selection until the next native touch.
  const highlights = doc.defaultView?.CSS.highlights;
  const paint = (range: Range) => highlights?.set('reader-touch', new Highlight(range));
  let start: { x: number; y: number } | null = null;
  let word: Range | undefined;
  let lastText = '';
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
        frame.focus({ preventScroll: true });
        selection.removeAllRanges();
        selection.addRange(range);
        selection.modify('move', 'backward', 'word');
        selection.modify('extend', 'forward', 'word');
        lastText = selection.toString();
        if (!lastText.trim()) return;
        word = selection.getRangeAt(0).cloneRange();
        paint(word);
        select();
        const watch = setInterval(() => {
          const text = frame.isConnected ? selection.toString() : '';
          if (!text.trim()) {
            clearInterval(watch);
            highlights?.delete('reader-touch');
            word = undefined;
            surface.hidden = false;
            if (frame.isConnected) clear();
          } else if (!word && text !== lastText) {
            highlights?.delete('reader-touch');
            lastText = text;
            select();
          }
        }, 150);
      }, 350);
    },
    { passive: true },
  );
  surface.addEventListener(
    'touchmove',
    (event) => {
      const point = event.touches[0];
      if (word && point && event.touches.length === 1) {
        if (event.cancelable) event.preventDefault();
        event.stopPropagation();
        const { x, y } = localPoint(point.clientX, point.clientY);
        const caret = doc.caretRangeFromPoint(x, y);
        if (!caret) return;
        const { startContainer: node, startOffset: offset } = caret;
        const range = word.cloneRange();
        const side = word.comparePoint(node, offset);
        if (side < 0) range.setStart(node, offset);
        if (side > 0) range.setEnd(node, offset);
        doc
          .getSelection()
          ?.setBaseAndExtent(
            range.startContainer,
            range.startOffset,
            range.endContainer,
            range.endOffset,
          );
        paint(range);

        return;
      }

      if (!start || !point || Math.hypot(point.clientX - start.x, point.clientY - start.y) >= 10) {
        stopHold();
        start = null;
      }
    },
    { passive: false },
  );
  const finish = (event: TouchEvent) => {
    stopHold();
    if (word) {
      // Keep the original touch target until the drag ends, then let iOS handle subsequent touches.
      surface.hidden = true;
      word = undefined;
      if (event.cancelable) event.preventDefault();
      event.stopPropagation();
      const text = doc.getSelection()?.toString();
      if (text && text !== lastText) {
        lastText = text;
        select();
      }

      return;
    }

    if (!start || event.type === 'touchcancel') return;
    const point = localPoint(start.x, start.y);
    start = null;
    const href = doc.elementFromPoint(point.x, point.y)?.closest('a[href]')?.getAttribute('href');
    if (href) {
      event.stopPropagation();
      openLink(href);
    }
  };

  surface.addEventListener('touchcancel', finish);
  surface.addEventListener('touchend', finish);
}
