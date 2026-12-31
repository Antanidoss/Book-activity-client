import { useQuery } from '@apollo/client';
import { Button, Empty } from 'antd';
import { translate } from 'app/language';
import { CustomSpin } from 'commonComponents';
import BookListLayout from 'commonComponents/BookListLayout';
import { GET_LIBRARY_PICKS, GetBooksItem } from 'query';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import BookOfList from './item';
import LibraryTour from './LibraryTour';
import styles from './index.module.css';

const titles = {
  PERSONAL: 'Для вас',
  POPULAR: 'Популярно у читателей',
  RATED: 'С высокой оценкой',
  RECENT: 'Недавно в библиотеке',
  DAILY: 'Подборка дня',
};

type Section = { kind: keyof typeof titles; items: GetBooksItem[] };

function BookSection({ kind, items, first }: Section & { first: boolean }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [canExpand, setCanExpand] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const onAdded = useCallback((id: string) => setAdded((ids) => [...ids, id]), []);
  const title = titles[kind];
  const action = expanded ? 'Свернуть' : 'Все';

  useLayoutEffect(() => {
    const row = rowRef.current;
    if (!row) return;

    const measure = () => {
      const overflow =
        row.scrollWidth > row.clientWidth ||
        row.firstElementChild?.getBoundingClientRect().top !==
          row.lastElementChild?.getBoundingClientRect().top;
      setCanExpand(overflow);
      if (!overflow) setExpanded(false);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);

    return () => observer.disconnect();
  }, [items.length]);

  return (
    <section aria-label={title}>
      <div className={styles.heading}>
        <h3>{title}</h3>
        {canExpand && (
          <Button
            type="link"
            aria-label={`${action} · ${title}`}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {action}
          </Button>
        )}
      </div>
      <div ref={rowRef} className={expanded ? styles.expanded : styles.row}>
        {items.map((book, index) => (
          <BookOfList
            key={book.id}
            eager={first && index < 3}
            book={added.includes(book.id) ? { ...book, isActiveBook: true } : book}
            onAdded={onAdded}
          />
        ))}
      </div>
    </section>
  );
}

export default function LibraryPicks({ showTour }: { showTour: boolean }) {
  const { data, loading, error, refetch } = useQuery<{ libraryPicks: Section[] }>(
    GET_LIBRARY_PICKS,
    {
      fetchPolicy: 'no-cache',
      notifyOnNetworkStatusChange: true,
    },
  );
  if (loading) return <CustomSpin loading />;
  if (error)
    return (
      <Empty description="Не удалось загрузить подборки.">
        <Button onClick={() => void refetch().catch(() => {})}>{translate('Try again')}</Button>
      </Empty>
    );

  const sections = data?.libraryPicks ?? [];

  return (
    <>
      {showTour && (
        <LibraryTour canAdd={sections.some((s) => s.items.some((b) => !b.isActiveBook))} />
      )}
      {sections.length ? (
        <BookListLayout list="picks">
          {sections.map((section, index) => (
            <BookSection key={section.kind} {...section} first={index === 0} />
          ))}
        </BookListLayout>
      ) : (
        <Empty description={translate('No books available')} />
      )}
    </>
  );
}
