import BookCover from 'components/common/BookCover';
import React, { useEffect, useState } from 'react';
import { useQuery } from '@apollo/client';
import { Button, Modal, Pagination, Spin } from 'antd';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { translate } from 'app/language';
import { ROUT_PAGE_NAME } from 'common';
import { GET_PROFILE_SHELVES, GET_PROFILE_ACTIVE_BOOKS, GET_WANTED_BOOKS } from 'query';
import { ProfileBook } from 'query/users/models';
import styles from './index.module.css';

type Page<T> = { totalCount: number; items: T[] };
type Shelves = {
  reading: Page<{ book: ProfileBook }>;
  finished: Page<{ book: ProfileBook }>;
  wanted: Page<ProfileBook>;
};
const bookLink = (book: ProfileBook) => (
  <Link key={book.id} to={`${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${book.id}`} title={book.title}>
    {book.imageDataBase64 ? (
      <BookCover
        imageDataBase64={book.imageDataBase64}
        openLibraryCoverId={book.openLibraryCoverId}
        alt={book.title}
      />
    ) : (
      <span>{book.title}</span>
    )}
  </Link>
);

function ShelfList({ userId, kind }: { userId: string; kind: number }) {
  const [page, setPage] = useState(1);
  const wanted = kind === 2;
  const { data, loading, error, refetch } = useQuery(
    wanted ? GET_WANTED_BOOKS : GET_PROFILE_ACTIVE_BOOKS,
    {
      variables: {
        userId,
        skip: (page - 1) * 10,
        take: 10,
        ...(wanted ? {} : { completed: kind === 1 }),
      },
      fetchPolicy: 'network-only',
    },
  );
  const result = wanted ? data?.wantedBooks : data?.activeBooks;
  const lastPage = Math.max(1, Math.ceil((result?.totalCount ?? 0) / 10));
  useEffect(() => {
    if (!loading && !error && result && page > lastPage) setPage(lastPage);
  }, [error, lastPage, loading, page, result]);
  if (loading) return <Spin />;
  if (error) return <Button onClick={() => void refetch()}>{translate('Try again')}</Button>;
  if (result && page > lastPage) return <Spin />;
  const books: ProfileBook[] = wanted
    ? (result?.items ?? [])
    : (result?.items ?? []).map((item: { book: ProfileBook }) => item.book);

  return (
    <>
      <div className={styles.allShelfBooks}>
        {books.map((book) => (
          <div key={book.id}>
            {bookLink(book)}{' '}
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

export default function ProfileBooks({ userId }: { userId: string }) {
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<number>();
  const { data, loading, error, refetch } = useQuery<Shelves>(GET_PROFILE_SHELVES, {
    variables: { userId },
    fetchPolicy: 'network-only',
  });
  if (loading) return <Spin />;
  if (error || !data)
    return <Button onClick={() => void refetch()}>{translate('Try again')}</Button>;
  const unfinished = data.reading.items.map((item) => item.book);
  const sections = [
    { title: 'Currently reading', books: unfinished, count: data.reading.totalCount },
    {
      title: 'Read',
      books: data.finished.items.map((item) => item.book),
      count: data.finished.totalCount,
    },
    { title: 'Want to read', books: data.wanted.items, count: data.wanted.totalCount },
    { title: 'Not finished', books: unfinished, count: data.reading.totalCount },
  ];

  return (
    <section className={styles.shelves} aria-label={translate('Reading status')}>
      {offset > 0 && (
        <Button
          className={styles.previousShelf}
          shape="circle"
          icon={<LeftOutlined />}
          aria-label={translate('Previous book categories')}
          onClick={() => setOffset(0)}
        />
      )}
      <div className={styles.shelfGrid}>
        {sections.slice(offset, offset + 3).map((section, index) => (
          <div className={styles.shelf} key={section.title}>
            <div className={styles.shelfHeader}>
              <strong>{translate(section.title)}</strong>
              <Button type="link" onClick={() => setSelected(offset + index)}>
                {translate('All books')}
              </Button>
            </div>
            <div>
              {section.count} {translate('books')}
            </div>
            <div className={styles.shelfCovers}>{section.books.map(bookLink)}</div>
          </div>
        ))}
      </div>
      {offset === 0 && (
        <Button
          className={styles.nextShelf}
          shape="circle"
          icon={<RightOutlined />}
          aria-label={translate('Next book categories')}
          onClick={() => setOffset(1)}
        />
      )}
      <Modal
        open={selected !== undefined}
        title={selected === undefined ? '' : translate(sections[selected].title)}
        footer={null}
        onCancel={() => setSelected(undefined)}
      >
        {selected !== undefined && (
          <ShelfList key={`${userId}:${selected}`} userId={userId} kind={selected} />
        )}
      </Modal>
    </section>
  );
}
