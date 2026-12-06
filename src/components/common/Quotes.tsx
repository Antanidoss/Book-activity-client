import { gql, useQuery } from '@apollo/client';
import { LikeOutlined, LikeTwoTone } from '@ant-design/icons';
import { Button, List, Pagination, Typography } from 'antd';
import { bookNoteApi, isBadStatusCode } from 'api';
import { translate, useLanguage } from 'app/language';
import { ROUT_PAGE_NAME } from 'common';
import DeleteQuote from 'components/common/DeleteQuote';
import { quoteStyle } from 'components/common/quoteStyle';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { userSelectors, useAppSelector } from 'store';

const GET_QUOTES = gql`
  query Quotes($bookId: UUID, $userId: UUID, $skip: Int!, $take: Int!) {
    quotes(bookId: $bookId, userId: $userId, skip: $skip, take: $take) {
      totalCount
      items {
        id
        note
        bookId
        bookTitle
        userId
        userName
        likesCount
        hasLike
        activeBookId
        quoteFileVersion
        quoteLocation
      }
    }
  }
`;

type Quote = {
  id: string;
  note: string;
  bookId: string;
  bookTitle: string;
  userId: string;
  userName: string;
  likesCount: number;
  hasLike: boolean;
  activeBookId: string | null;
  quoteFileVersion: string | null;
  quoteLocation: string | null;
};

export default function Quotes({
  bookId,
  userId,
  onDeleted,
}: {
  bookId?: string;
  userId?: string;
  onDeleted?: () => void;
}) {
  useLanguage();
  const navigate = useNavigate();
  const authenticated = useAppSelector(userSelectors.isAuthenticated);
  const currentUserId = useAppSelector(userSelectors.userId);
  const [page, setPage] = useState(1);
  const filters = useRef({ bookId, userId });
  const [pending, setPending] = useState<string[]>([]);
  const { data, loading, error, refetch } = useQuery<{
    quotes: { items: Quote[]; totalCount: number };
  }>(GET_QUOTES, {
    variables: { bookId, userId, skip: (page - 1) * 10, take: 10 },
    fetchPolicy: 'network-only',
  });
  const lastPage = Math.max(1, Math.ceil((data?.quotes.totalCount ?? 0) / 10));
  useEffect(() => {
    if (filters.current.bookId !== bookId || filters.current.userId !== userId) {
      filters.current = { bookId, userId };
      setPage(1);
    } else if (!loading && !error && data && page > lastPage) {
      setPage(lastPage);
    }
  }, [bookId, userId, loading, error, data, page, lastPage]);

  async function toggle(quote: Quote) {
    if (!authenticated) {
      navigate(ROUT_PAGE_NAME.USER_LOGIN);

      return;
    }

    if (pending.includes(quote.id)) return;
    setPending((previous) => [...previous, quote.id]);
    try {
      const result = quote.hasLike
        ? await bookNoteApi.removeLike(quote.id)
        : await bookNoteApi.addLike(quote.id);
      if (!isBadStatusCode(result.status)) await refetch();
    } catch {
      /* The API interceptor reports errors. */
    } finally {
      setPending((previous) => previous.filter((id) => id !== quote.id));
    }
  }

  return (
    <section>
      <Typography.Title level={4}>{translate('Quotes')}</Typography.Title>
      {error ? (
        <div>
          {translate('Could not load quotes.')}{' '}
          <Button onClick={() => void refetch()}>{translate('Try again')}</Button>
        </div>
      ) : (
        <>
          <List
            loading={loading || page > lastPage}
            locale={{ emptyText: translate('No quotes yet.') }}
            dataSource={page > lastPage ? [] : (data?.quotes.items ?? [])}
            renderItem={(quote) => (
              <List.Item key={quote.id}>
                <div style={{ width: '100%' }}>
                  <div>
                    <Link
                      to={
                        bookId
                          ? `${ROUT_PAGE_NAME.USER_PROFILE}?userId=${quote.userId}`
                          : `/book?bookId=${quote.bookId}`
                      }
                    >
                      {bookId ? quote.userName : quote.bookTitle}
                    </Link>
                  </div>
                  <p style={quoteStyle}>{quote.note}</p>
                  <Button
                    style={{ marginInlineEnd: 8 }}
                    aria-label={translate(quote.hasLike ? 'Remove like' : 'Like')}
                    aria-pressed={quote.hasLike}
                    disabled={pending.includes(quote.id)}
                    onClick={() => void toggle(quote)}
                  >
                    {quote.hasLike ? <LikeTwoTone /> : <LikeOutlined />} {quote.likesCount}
                  </Button>
                  {authenticated &&
                    currentUserId === quote.userId &&
                    quote.activeBookId &&
                    quote.quoteFileVersion &&
                    quote.quoteLocation && (
                      <Link
                        style={{ marginInlineEnd: 8 }}
                        target="_blank"
                        rel="noopener noreferrer"
                        to={`/reader/${quote.activeBookId}?${new URLSearchParams({ quoteFileVersion: quote.quoteFileVersion, quoteLocation: quote.quoteLocation })}`}
                      >
                        {translate('Open quote in reader')}
                      </Link>
                    )}
                  {authenticated && currentUserId === quote.userId && (
                    <DeleteQuote
                      id={quote.id}
                      onDeleted={() => {
                        onDeleted?.();
                        if (page > 1 && data?.quotes.items.length === 1) setPage(page - 1);
                        else void refetch();
                      }}
                    />
                  )}
                </div>
              </List.Item>
            )}
          />
          <Pagination
            hideOnSinglePage
            current={page}
            pageSize={10}
            total={data?.quotes.totalCount ?? 0}
            onChange={setPage}
            showSizeChanger={false}
          />
        </>
      )}
    </section>
  );
}
