import { useQuery } from '@apollo/client';
import { Button, Empty } from 'antd';
import { translate } from 'app/language';
import { CustomSpin } from 'commonComponents';
import BookListLayout from 'commonComponents/BookListLayout';
import { GET_LIBRARY_PICKS, GetBooksItem } from 'query';
import { useState } from 'react';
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

function BookSection({ kind, items }: Section) {
  const [expanded, setExpanded] = useState(false);
  const [added, setAdded] = useState<string[]>([]);
  const title = titles[kind];
  const action = expanded ? 'Свернуть' : 'Все';

  return (
    <section aria-label={title}>
      <div className={styles.heading}>
        <h3>{title}</h3>
        {items.length > 3 && (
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
      <div className={expanded ? styles.expanded : styles.row}>
        {items.map((book) => (
          <BookOfList
            key={book.id}
            book={added.includes(book.id) ? { ...book, isActiveBook: true } : book}
            onAdded={() => setAdded((ids) => [...ids, book.id])}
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
          {sections.map((section) => (
            <BookSection key={section.kind} {...section} />
          ))}
        </BookListLayout>
      ) : (
        <Empty description={translate('No books available')} />
      )}
    </>
  );
}
