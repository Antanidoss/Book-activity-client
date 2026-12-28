import { createContext, useMemo, useEffect, useRef, useState, type ReactNode } from 'react';
import { sharedObserver } from '../common/sharedObserver';

const nearby = sharedObserver({ rootMargin: '800px 0px' });
const visible = sharedObserver({ threshold: [0, 0.5, 1] });
const checks = new Set<() => void>();
let layout: ResizeObserver | undefined;

function checkViews() {
  checks.forEach((check) => check());
}

function listen(check: () => void, active: boolean) {
  if (active) {
    if (!checks.size) {
      if (typeof ResizeObserver !== 'undefined') {
        layout = new ResizeObserver(checkViews);
        layout.observe(document.body);
      }

      window.addEventListener('scroll', checkViews, { passive: true });
      window.addEventListener('resize', checkViews);
      document.addEventListener('visibilitychange', checkViews);
    }

    checks.add(check);
  } else if (checks.delete(check) && !checks.size) {
    layout?.disconnect();
    layout = undefined;
    window.removeEventListener('scroll', checkViews);
    window.removeEventListener('resize', checkViews);
    document.removeEventListener('visibilitychange', checkViews);
  }
}

export function observeView(element: Element, mark: () => void) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let marked = false;

  const enough = () => {
    if (document.hidden) return false;
    const r = element.getBoundingClientRect();
    const height = Math.min(r.bottom, window.innerHeight) - Math.max(0, r.top);

    return r.height > 0 && height >= Math.min(r.height, window.innerHeight) / 2;
  };

  const check = () => {
    if (marked) return;
    if (!checks.has(check) || !enough()) {
      clearTimeout(timer);
      timer = undefined;
    } else if (timer === undefined) {
      timer = setTimeout(() => {
        timer = undefined;
        if (!enough()) return;
        marked = true;
        listen(check, false);
        mark();
      }, 2000);
    }
  };

  // Tall posts can cross half the viewport without crossing 50% of their own height.
  const stop = visible(element, ({ isIntersecting }) => {
    if (marked) return;
    listen(check, isIntersecting);
    check();
  });

  return () => {
    stop();
    listen(check, false);
    clearTimeout(timer);
  };
}

type Summary = {
  item: object;
  userId?: string;
  likes?: { count: number; liked: boolean };
  commentCount: number;
};

export const FeedSlotContext = createContext<{
  summary: { current?: Summary };
  setPinned: (value: boolean) => void;
} | null>(null);

// Reserve space until the observer can measure the actual card.
const estimatedHeight = 420;

export function FeedSlot({
  id,
  children,
  eager,
  restoring,
}: {
  id?: string;
  children: ReactNode;
  eager: boolean;
  restoring?: boolean;
}) {
  const node = useRef<HTMLDivElement>(null);
  const summary = useRef<Summary>();
  const [pinned, setPinned] = useState(false);
  const [focused, setFocused] = useState(false);
  const slot = useMemo(() => ({ summary, setPinned }), []);
  const [height, setHeight] = useState(() =>
    eager || restoring || typeof IntersectionObserver === 'undefined' ? undefined : estimatedHeight,
  );

  useEffect(() => {
    if (restoring || typeof IntersectionObserver === 'undefined') return;
    const element = node.current!;

    return nearby(element, ({ isIntersecting, boundingClientRect }) => {
      setHeight(isIntersecting ? undefined : boundingClientRect.height || undefined);
    });
  }, [restoring]);

  const hidden = !!height && !pinned && !focused && !restoring;

  return (
    <div
      id={id}
      ref={node}
      style={hidden ? { height } : undefined}
      tabIndex={hidden ? 0 : undefined}
      aria-label={hidden ? 'Показать публикацию' : undefined}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
    >
      {!hidden && <FeedSlotContext.Provider value={slot}>{children}</FeedSlotContext.Provider>}
    </div>
  );
}
