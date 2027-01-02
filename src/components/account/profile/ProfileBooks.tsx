import { freshMs, refreshOnFocus } from 'components/common/refreshOnFocus';
import BookCoverLink from 'components/activeBook/allActiveBooks/BookCoverLink';
import { memo, useEffect, useRef, useState } from 'react';
import { useQuery } from '@apollo/client';
import { Button, Modal, Pagination, Spin } from 'antd';
import { GlobalOutlined, LockOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { formatBookCount, translate } from 'app/language';
import { ROUT_PAGE_NAME } from 'common';
import {
  GET_PROFILE_SHELVES,
  GET_PROFILE_SHELF_BOOKS,
  GET_PROFILE_ACTIVE_BOOKS,
  GET_WANTED_BOOKS,
} from 'query';
import { ProfileBook } from 'query/users/models';
import styles from './index.module.css';

type Page<T> = { totalCount: number; items: T[] };
type Shelf = { id: string; name: string; count: number; books: ProfileBook[]; isPublic?: boolean };
type Shelves = {
  profileShelves?: { order: string[]; shelves: Shelf[] };
  reading: Page<{ book: ProfileBook }>;
  finished: Page<{ book: ProfileBook }>;
  wanted: Page<ProfileBook>;
};
const previewLimit = 6;

export function useRefreshShelves(
  refetch: () => Promise<unknown>,
  loading: boolean,
  failed: boolean,
) {
  const nextRefresh = useRef(0);
  useEffect(() => {
    nextRefresh.current = loading ? Infinity : failed ? 0 : Date.now() + freshMs;
  }, [loading, failed]);

  useEffect(() => {
    const refresh = async () => {
      nextRefresh.current = Infinity;
      try {
        await refetch();
        nextRefresh.current = Date.now() + freshMs;
      } catch {
        nextRefresh.current = 0;
      }
    };

    const stop = refreshOnFocus(() => nextRefresh.current, refresh);
    window.addEventListener('shelves-updated', refresh);

    return () => {
      stop();
      window.removeEventListener('shelves-updated', refresh);
    };
  }, [refetch]);
}

function ShelfList({ userId, id }: { userId: string; id: string }) {
  const [page, setPage] = useState(1);
  const active = id === 'Reading' || id === 'Finished';
  const wanted = id === 'Want to read';
  const { data, loading, error, refetch } = useQuery(
    active ? GET_PROFILE_ACTIVE_BOOKS : wanted ? GET_WANTED_BOOKS : GET_PROFILE_SHELF_BOOKS,
    {
      variables: {
        userId,
        skip: (page - 1) * 10,
        take: 10,
        ...(active ? { completed: id === 'Finished' } : wanted ? {} : { shelfId: id }),
      },
      fetchPolicy: 'no-cache',
    },
  );
  useRefreshShelves(refetch, loading, !!error);
  const result = active ? data?.activeBooks : wanted ? data?.wantedBooks : data?.profileShelfBooks;
  const lastPage = Math.max(1, Math.ceil((result?.totalCount ?? 0) / 10));
  useEffect(() => {
    if (!loading && !error && result && page > lastPage) setPage(lastPage);
  }, [error, lastPage, loading, page, result]);
  if (loading) return <Spin />;
  if (error) return <Button onClick={() => void refetch()}>{translate('Try again')}</Button>;
  if (result && page > lastPage) return <Spin />;
  const books: ProfileBook[] = active
    ? (result?.items ?? []).map((item: { book: ProfileBook }) => item.book)
    : (result?.items ?? []);
  if (!result?.totalCount) return <p>{translate('This shelf is empty.')}</p>;

  return (
    <>
      <div className={styles.allShelfBooks}>
        {books.map((book) => (
          <div key={book.id}>
            {book.personalCoverUrl || book.coverUrl || book.openLibraryCoverId ? (
              <BookCoverLink
                book={book}
                fallback={
                  <span style={{ display: 'block', width: 40, height: 60, overflow: 'hidden' }}>
                    {book.title}
                  </span>
                }
              />
            ) : null}
            <Link to={`${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${book.id}`}>{book.title}</Link>
          </div>
        ))}
      </div>
      {result?.totalCount > 10 && (
        <Pagination
          current={page}
          pageSize={10}
          total={result.totalCount}
          showSizeChanger={false}
          onChange={setPage}
        />
      )}
    </>
  );
}

function ProfileBooks({ userId, isOwner = false }: { userId: string; isOwner?: boolean }) {
  const [selected, setSelected] = useState<string>();
  const [expanded, setExpanded] = useState(false);
  const { data, loading, error, refetch } = useQuery<Shelves>(GET_PROFILE_SHELVES, {
    variables: { userId },
    fetchPolicy: 'no-cache',
  });
  useRefreshShelves(refetch, loading, !!error || !data);
  if (loading) return <Spin />;
  if (error || !data)
    return <Button onClick={() => void refetch()}>{translate('Try again')}</Button>;
  const sections: Shelf[] = [
    {
      id: 'Reading',
      name: translate('Currently reading'),
      books: data.reading.items.map((item) => item.book),
      count: data.reading.totalCount,
    },
    {
      id: 'Finished',
      name: translate('Read'),
      books: data.finished.items.map((item) => item.book),
      count: data.finished.totalCount,
    },
    {
      id: 'Want to read',
      name: translate('Want to read'),
      books: data.wanted.items,
      count: data.wanted.totalCount,
    },
  ];
  if (data.profileShelves) {
    const { shelves, order } = data.profileShelves;
    sections.push(...shelves.filter((shelf) => isOwner || shelf.isPublic));
    sections.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  }

  const current = sections.find((shelf) => shelf.id === selected);

  return (
    <section className={styles.shelves} aria-label={translate('Reading status')}>
      <div className={styles.shelfGrid}>
        {(expanded ? sections : sections.slice(0, previewLimit)).map((section) => (
          <div className={styles.shelf} key={section.id}>
            <div className={styles.shelfHeader}>
              <strong title={section.name}>{section.name}</strong>
              <Button
                type="link"
                aria-label={`${translate('All books')} · ${section.name}`}
                onClick={() => setSelected(section.id)}
              >
                {translate('All books')}
              </Button>
            </div>
            <div className={styles.shelfMeta}>
              {formatBookCount(section.count)}
              {isOwner &&
                section.isPublic !== undefined &&
                (section.isPublic ? (
                  <GlobalOutlined
                    aria-label={translate('Public shelf')}
                    title={translate('Public shelf')}
                  />
                ) : (
                  <LockOutlined
                    aria-label={translate('Private shelf')}
                    title={translate('Private shelf')}
                  />
                ))}
            </div>
            <div className={styles.shelfCovers}>
              {section.books.map((book) => (
                <BookCoverLink key={book.id} book={book} fallback={<span>{book.title}</span>} />
              ))}
            </div>
          </div>
        ))}
      </div>
      {sections.length > previewLimit && (
        <Button
          className={styles.expandShelves}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {translate(expanded ? 'Show fewer shelves' : 'Show all shelves')}
        </Button>
      )}
      <Modal
        open={!!current}
        title={current?.name}
        styles={{ header: { overflowWrap: 'anywhere' } }}
        footer={null}
        onCancel={() => setSelected(undefined)}
      >
        {current && <ShelfList key={`${userId}:${current.id}`} userId={userId} id={current.id} />}
      </Modal>
    </section>
  );
}

export default memo(ProfileBooks);
