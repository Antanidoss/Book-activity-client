// Apply the canvas palette before the application bundle starts.
(() => {
  let mode;
  try {
    mode = globalThis.localStorage.getItem('book-activity-theme');
  } catch {
    // Use the device preference when storage is unavailable.
  }

  if (mode !== 'light' && mode !== 'dark') {
    mode = globalThis.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  globalThis.document.documentElement.dataset.theme = mode;
})();
