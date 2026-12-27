export function sharedObserver(options: IntersectionObserverInit) {
  const handlers = new Map<Element, (entry: IntersectionObserverEntry) => void>();
  let observer: IntersectionObserver | undefined;

  return (element: Element, handler: (entry: IntersectionObserverEntry) => void) => {
    observer ??= new IntersectionObserver((entries) => {
      for (const entry of entries) handlers.get(entry.target)?.(entry);
    }, options);
    handlers.set(element, handler);
    observer.observe(element);

    return () => {
      handlers.delete(element);
      observer?.unobserve?.(element);
      if (!handlers.size) {
        observer?.disconnect();
        observer = undefined;
      }
    };
  };
}
