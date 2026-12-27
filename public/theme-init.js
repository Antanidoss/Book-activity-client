// Apply the canvas palette before the application bundle starts.
(() => {
  let mode;
  try {
    mode = globalThis.localStorage.getItem('book-activity-theme');
  } catch {
    // Keep the dark default when storage is unavailable.
  }

  globalThis.document.documentElement.dataset.theme = mode === 'light' ? 'light' : 'dark';
  if (mode === 'light') {
    globalThis.document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', '#102542');
  }
})();
