import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from '@apollo/client';
import { Button, Empty, Pagination } from 'antd';
import { BOOKS_PER_PAGE } from 'common/constants';
import BookListLayout from '../../common/BookListLayout';
import { ShelfButton } from 'components/shelves';
import BookCard from './BookCard';
import AddActiveBook from '../addActiveBook';
import { instanceAxios } from 'api';
import { Link } from 'react-router-dom';
import { translate } from 'app/language';
import { ROUT_PAGE_NAME } from 'common';
import { CustomSpin } from 'commonComponents';
import { GET_WANTED_BOOKS } from 'query';
import { ProfileBook } from 'query/users/models';
import { userSelectors, useAppSelector } from 'store';

export default function WantedBooks() {
  const user = useAppSelector(userSelectors.curUser);
  const [page, setPage] = useState(1);
  const [pendingRemoval, setPendingRemoval] = useState<string[]>([]);
  const pageUser = useRef(user?.id);
  const { data, loading, error, refetch } = useQuery<{
    wantedBooks: { totalCount: number; items: ProfileBook[] };
  }>(GET_WANTED_BOOKS, {
    variables: { userId: user?.id, skip: (page - 1) * BOOKS_PER_PAGE, take: BOOKS_PER_PAGE },
    skip: !user?.id,
    fetchPolicy: 'network-only',
  });
  const lastPage = Math.max(1, Math.ceil((data?.wantedBooks.totalCount ?? 0) / BOOKS_PER_PAGE));
  useEffect(() => {
    if (pageUser.current !== user?.id) {
      pageUser.current = user?.id;
      setPage(1);

      return;
    }

    if (!loading && !error && data && page > lastPage) setPage(lastPage);
  }, [data, error, lastPage, loading, page, user?.id]);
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
  if (!books.length)
    return (
      <Empty description={translate('Your want to read list is empty')}>
        <Link to={ROUT_PAGE_NAME.ALL_BOOKS}>{translate('Explore the library')}</Link>
      </Empty>
    );

  return (
    <>
      <BookListLayout list="active">
        {books.map((book) => (
          <BookCard key={book.id} book={book}>
            {pendingRemoval.includes(book.id) ? (
              <Button onClick={() => void removeWanted(book.id)}>
                {translate('Retry moving book')}
              </Button>
            ) : book.isActiveBook ? (
              <Button onClick={() => void removeWanted(book.id)}>
                {translate('Remove from want to read')}
              </Button>
            ) : (
              <AddActiveBook
                bookId={book.id}
                buttonLabel="Started reading"
                onAddActiveBookSuccess={() => void removeWanted(book.id)}
              />
            )}
            <ShelfButton bookId={book.id} />
          </BookCard>
        ))}
      </BookListLayout>
      {(data?.wantedBooks.totalCount ?? 0) > BOOKS_PER_PAGE && (
        <Pagination
          current={page}
          pageSize={BOOKS_PER_PAGE}
          total={data?.wantedBooks.totalCount}
          showSizeChanger={false}
          onChange={setPage}
        />
      )}
    </>
  );
}
