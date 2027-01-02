import { Children, useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import YandexAd from './YandexAd';
import { BOOKS_PER_PAGE } from 'common/constants';
import styles from './BookListLayout.module.css';

type BookList = 'catalog' | 'active' | 'picks';

const adBlocks = {
  catalog: [
    'R-A-20647493-1',
    'R-A-20647493-5',
    'R-A-20647493-6',
    'R-A-20647493-7',
    'R-A-20647493-8',
    'R-A-20647493-9',
    'R-A-20647493-10',
    'R-A-20647493-11',
  ],
  active: ['R-A-20647493-2', 'R-A-20647493-12'],
};
const mobileThresholds = { picks: 3, catalog: 16, active: 5 };

export function scrollToBookList() {
  document.querySelector('.' + styles.layout)?.scrollIntoView?.({ block: 'start' });
}

function initialSidebarCount() {
  return window.matchMedia?.('(min-width: 992px)').matches ? 1 : null;
}

export default function BookListLayout({
  list,
  children,
  loadingCards,
  pagination,
  onPageSizeChange,
}: {
  list: BookList;
  children: ReactNode;
  loadingCards?: ReactNode[] | null;
  pagination?: ReactNode;
  onPageSizeChange?: (size: number) => void;
}) {
  const bookCount = Children.count(children);
  // Keep existing ad slots only while the incoming page has room for them.
  const itemCount = loadingCards ? Math.min(bookCount, loadingCards.length) : bookCount;
  const blocks = adBlocks[list === 'picks' ? 'catalog' : list];
  const shelfRef = useRef<HTMLDivElement>(null);
  const adsRef = useRef<HTMLDivElement>(null);
  const [unfilled, setUnfilled] = useState<string[]>([]);
  const onNoFill = useCallback((id: string) => {
    setUnfilled((previous) => (previous.includes(id) ? previous : [...previous, id]));
  }, []);
  const [sidebarCount, setSidebarCount] = useState<number | null>(initialSidebarCount);
  const compact = sidebarCount === null;

  useLayoutEffect(() => {
    const shelf = shelfRef.current;
    const ads = adsRef.current;
    if (!shelf || !ads) return;
    if (typeof ResizeObserver === 'undefined') {
      onPageSizeChange?.(BOOKS_PER_PAGE);
      const resize = () => setSidebarCount(initialSidebarCount());
      window.addEventListener('resize', resize);

      return () => window.removeEventListener('resize', resize);
    }

    const measuredHeights: number[] = [];

    const measure = () => {
      const style = getComputedStyle(shelf);
      if (style.display === 'contents') {
        // Both mobile grids (3 and 5 columns) fit 15 books on either side of the banner.
        onPageSizeChange?.(30);
        setSidebarCount(null);

        return;
      }

      if (onPageSizeChange) {
        const tracks = style.gridTemplateColumns;
        const columns = tracks && tracks !== 'none' ? tracks.split(' ').length : 0;
        onPageSizeChange(columns ? columns * 5 : BOOKS_PER_PAGE);
      }

      if (compact) {
        // Mount the sidebar before measuring so the compact banner cannot set its row height.
        setSidebarCount(1);
        if (unfilled.length) setUnfilled([]);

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
        } else if (unfilled.includes(blocks[index])) {
          measuredHeights[index] = 0;
        }
      });

      let used = 0;
      let count = 0;
      for (let i = 0; i < blocks.length; i++) {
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
  }, [itemCount, blocks, unfilled, compact, onPageSizeChange]);

  const mobileCount = itemCount >= mobileThresholds[list] ? 1 : 0;
  const slots = blocks.slice(0, itemCount ? (sidebarCount ?? mobileCount) : 0);

  const layout = (
    <div className={`${styles.layout} ${styles[list]}`}>
      <div
        ref={shelfRef}
        className={styles.shelf}
        role={loadingCards ? 'status' : undefined}
        aria-label={loadingCards ? 'Загрузка книг' : undefined}
      >
        {loadingCards ?? children}
      </div>
      {compact && pagination}
      <div ref={adsRef} className={styles.ads}>
        {slots.map((blockId) => (
          <YandexAd
            key={compact ? `compact-${blockId}` : blockId}
            blockId={blockId}
            onNoFill={onNoFill}
          />
        ))}
      </div>
    </div>
  );

  return (
    <>
      {layout}
      {!compact && pagination}
    </>
  );
}
