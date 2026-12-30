type Tour = 'library' | 'reader';
const fallback = new Map<string, string>();

export function setTourStatus(id: string, status: 'pending' | 'seen', tour: Tour = 'library') {
  const key = tour + '-tour:' + id;
  try {
    localStorage.setItem(key, status);
    fallback.delete(key);
  } catch {
    fallback.set(key, status);
  }
}

export function getTourStatus(id: string, tour: Tour = 'library') {
  const key = tour + '-tour:' + id;
  let status = fallback.get(key);
  try {
    status ??= localStorage.getItem(key) ?? undefined;
  } catch {
    // Storage may be unavailable in private browsing.
  }

  return status;
}
