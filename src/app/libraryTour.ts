const fallback = new Map<string, string>();

export function setTourStatus(id: string, status: 'pending' | 'seen') {
  try {
    localStorage.setItem('library-tour:' + id, status);
    fallback.delete(id);
  } catch {
    fallback.set(id, status);
  }
}

export function getTourStatus(id: string) {
  let status = fallback.get(id);
  try {
    status ??= localStorage.getItem('library-tour:' + id) ?? undefined;
  } catch {
    // Storage may be unavailable in private browsing.
  }

  return status;
}
