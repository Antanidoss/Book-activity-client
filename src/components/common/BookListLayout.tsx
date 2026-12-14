import { Children, type ReactNode } from 'react';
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

  return (
    <div className={`${styles.layout} ${styles[list]}`}>
      <div className={styles.shelf}>{children}</div>
      <div className={styles.ads}>
        {adSlots
          .filter(({ minBooks }) => bookCount >= minBooks)
          .map((slot) => (
            <YandexAd key={slot[list]} blockId={slot[list]} />
          ))}
      </div>
    </div>
  );
}
