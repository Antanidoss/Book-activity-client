import { Children, useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import YandexAd from './YandexAd';
import styles from './BookListLayout.module.css';

type BookList = 'catalog' | 'active';

const adSlots = [
  { minBooks: 1, catalog: 'R-A-20647493-1', active: 'R-A-20647493-2' },
  { minBooks: 3, catalog: 'R-A-20647493-4', active: 'R-A-20647493-4' },
  { minBooks: 21, catalog: 'R-A-20647493-3', active: 'R-A-20647493-3' },
  { minBooks: 31, catalog: 'R-A-20647493-2', active: 'R-A-20647493-1' },
];

export default function BookListLayout({
  list,
  children,
}: {
  list: BookList;
  children: ReactNode;
}) {
  const bookCount = Children.count(children);
  const shelfRef = useRef<HTMLDivElement>(null);
  const adsRef = useRef<HTMLDivElement>(null);
  const [unfilled, setUnfilled] = useState<string[]>([]);
  const onNoFill = useCallback((id: string) => {
    setUnfilled((previous) => (previous.includes(id) ? previous : [...previous, id]));
  }, []);
  const [sidebarCount, setSidebarCount] = useState<number | null>(() =>
    typeof ResizeObserver !== 'undefined' && window.matchMedia?.('(min-width: 992px)').matches
      ? 1
      : null,
  );

  useLayoutEffect(() => {
    const shelf = shelfRef.current;
    const ads = adsRef.current;
    if (!shelf || !ads || typeof ResizeObserver === 'undefined') return;
    const measuredHeights: number[] = [];

    const measure = () => {
      if (getComputedStyle(shelf).display === 'contents') {
        setSidebarCount(null);

        return;
      }

      const available = shelf.getBoundingClientRect().height;
      ads.style.setProperty('--ad-stack-height', `${ads.getBoundingClientRect().height}px`);
      let estimate = 660;
      Array.from(ads.children).forEach((element, index) => {
        const height = element.getBoundingClientRect().height;
        if (height > 0) {
          measuredHeights[index] = height;
          estimate = height;
        } else if (unfilled.includes(adSlots[index][list])) {
          measuredHeights[index] = 0;
        }
      });

      let used = 0;
      let count = 0;
      for (let i = 0; i < adSlots.length; i++) {
        const height = measuredHeights[i] ?? estimate;
        const next = used + (used && height ? 24 : 0) + height;
        if (used > 0 && next > available) break;
        used = next;
        count++;
      }

      setSidebarCount(count);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(shelf);
    observer.observe(ads);

    return () => observer.disconnect();
  }, [bookCount, list, unfilled]);

  const slots =
    sidebarCount === null
      ? adSlots.filter(({ minBooks }) => bookCount >= minBooks)
      : adSlots.slice(0, bookCount ? sidebarCount : 0);

  return (
    <div className={`${styles.layout} ${styles[list]}`}>
      <div ref={shelfRef} className={styles.shelf}>
        {children}
      </div>
      <div ref={adsRef} className={styles.ads}>
        {slots.map((slot) => (
          <YandexAd key={slot[list]} blockId={slot[list]} onNoFill={onNoFill} />
        ))}
      </div>
    </div>
  );
}
