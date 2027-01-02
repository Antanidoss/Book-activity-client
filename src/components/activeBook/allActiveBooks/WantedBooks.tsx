import { memo, useCallback, useEffect, useState } from 'react';
import { useQuery } from '@apollo/client';
import { Button, Empty, Pagination } from 'antd';
import { BOOKS_PER_PAGE } from 'common/constants';
import BookListLayout, { scrollToBookList } from '../../common/BookListLayout';
import { ShelfButton } from 'components/shelves';
import styles from './item/index.module.css';
import BookCard from './BookCard';
import { PersonalCoverButton } from './PersonalCover';
import AddActiveBook from '../addActiveBook';
import { instanceAxios } from 'api';
import { Link } from 'react-router-dom';
import { translate } from 'app/language';
import { type ActiveBookFilterType, ROUT_PAGE_NAME } from 'common';
import { CustomSpin } from 'commonComponents';
import { GET_WANTED_BOOKS } from 'query';
import { ProfileBook } from 'query/users/models';
import { userSelectors, useAppSelector } from 'store';

export const PlannedBook = memo(function PlannedBook({
  book,
  refresh,
}: {
  book: ProfileBook & { isWanted?: boolean };
  refresh: () => void;
}) {
  return (
    <BookCard compact book={book}>
      {book.isWanted !== false && (
        <span className={styles.details}>{translate('Want to read')}</span>
      )}
      <div className={styles.actions}>
        <AddActiveBook
          bookId={book.id}
          buttonLabel="Started reading"
          available={!!book.publicEditionId}
          onAddActiveBookSuccess={refresh}
        />
        <ShelfButton bookId={book.id} />
        <PersonalCoverButton book={book} refresh={refresh} />
      </div>
    </BookCard>
  );
});

export default function WantedBooks({ filter }: { filter?: ActiveBookFilterType }) {
  const userId = useAppSelector(userSelectors.curUser)?.id;
  const title = filter?.bookTitle;
  const [paginationState, setPaginationState] = useState({ userId, filter, page: 1 });
  const [pendingRemoval, setPendingRemoval] = useState<string[]>([]);
  const page =
    paginationState.userId === userId && paginationState.filter === filter
      ? paginationState.page
      : 1;
  const setPage = useCallback(
    (page: number) => setPaginationState({ userId, filter, page }),
    [userId, filter],
  );
  const { data, loading, error, refetch } = useQuery<{
    wantedBooks: { totalCount: number; items: ProfileBook[] };
  }>(GET_WANTED_BOOKS, {
    variables: {
      userId,
      filter: title ? { title: { contains: title } } : undefined,
      skip: (page - 1) * BOOKS_PER_PAGE,
      take: BOOKS_PER_PAGE,
    },
    skip: !userId,
    fetchPolicy: 'network-only',
  });
  const lastPage = Math.max(1, Math.ceil((data?.wantedBooks.totalCount ?? 0) / BOOKS_PER_PAGE));
  const refresh = useCallback(() => void refetch().catch(() => {}), [refetch]);
  useEffect(() => {
    if (!loading && !error && data && page > lastPage) setPage(lastPage);
  }, [data, error, lastPage, loading, page, setPage]);
  const removeWanted = async (bookId: string) => {
    try {
      await instanceAxios.put(`/user/wanted-books/${bookId}`, false, {
        headers: { 'Content-Type': 'application/json' },
      });
    } catch {
      setPendingRemoval((previous) =>
        previous.includes(bookId) ? previous : [...previous, bookId],
      );

      return;
    }

    setPendingRemoval((previous) => previous.filter((id) => id !== bookId));
    if (page > 1 && data?.wantedBooks.items.length === 1) setPage(page - 1);
    else await refetch().catch(() => {});
  };

  if (loading) return <CustomSpin loading />;
  if (error)
    return (
      <Empty description={translate('Could not load your books.')}>
        <Button onClick={() => void refetch()}>{translate('Try again')}</Button>
      </Empty>
    );
  if (data && page > lastPage) return <CustomSpin loading />;
  const books = data?.wantedBooks.items ?? [];
  if (!books.length && title)
    return <Empty description={translate('No books match your filters')} />;
  if (!books.length)
    return (
      <Empty description={translate('Your want to read list is empty')}>
        <Link to={ROUT_PAGE_NAME.ALL_BOOKS}>{translate('Explore the library')}</Link>
      </Empty>
    );

  const pagination = (data?.wantedBooks.totalCount ?? 0) > BOOKS_PER_PAGE && (
    <Pagination
      current={page}
      pageSize={BOOKS_PER_PAGE}
      total={data?.wantedBooks.totalCount}
      showSizeChanger={false}
      onChange={(value) => {
        setPage(value);
        scrollToBookList();
      }}
    />
  );

  return (
    <BookListLayout list="active" pagination={pagination}>
      {books.map((book) =>
        book.isActiveBook ? (
          <BookCard compact key={book.id} book={book}>
            <Button onClick={() => void removeWanted(book.id)}>
              {translate(
                pendingRemoval.includes(book.id) ? 'Retry moving book' : 'Remove from want to read',
              )}
            </Button>
            <ShelfButton bookId={book.id} />
            <PersonalCoverButton book={book} refresh={refresh} />
          </BookCard>
        ) : (
          <PlannedBook key={book.id} book={book} refresh={refresh} />
        ),
      )}
    </BookListLayout>
  );
}
