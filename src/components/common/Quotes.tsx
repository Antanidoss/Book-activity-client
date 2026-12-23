import { gql, useQuery } from '@apollo/client';
import { DownOutlined, LikeOutlined, LikeTwoTone } from '@ant-design/icons';
import { Button, List, Pagination, Typography, message } from 'antd';
import { bookNoteApi, isBadStatusCode } from 'api';
import { translate } from 'app/language';
import { ROUT_PAGE_NAME } from 'common';
import DeleteQuote from 'components/common/DeleteQuote';
import BookMention from 'components/common/BookMention';
import { quoteStyle } from 'components/common/quoteStyle';
import { useEffect, useRef, useState } from 'react';
import { useLoginRedirect } from 'app/useLoginRedirect';
import { Link } from 'react-router-dom';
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
        bookImageDataBase64
        bookOpenLibraryCoverId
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
  bookImageDataBase64: string | null;
  bookOpenLibraryCoverId?: number | null;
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
  loadMore = false,
}: {
  bookId?: string;
  userId?: string;
  onDeleted?: () => void;
  loadMore?: boolean;
}) {
  const redirectToLogin = useLoginRedirect();
  const authenticated = useAppSelector(userSelectors.isAuthenticated);
  const currentUserId = useAppSelector(userSelectors.userId);
  const [page, setPage] = useState(1);
  const filters = useRef({ bookId, userId });
  const [pending, setPending] = useState<string[]>([]);
  const [loadingMore, setLoadingMore] = useState(false);
  const { data, loading, error, refetch, fetchMore, updateQuery } = useQuery<{
    quotes: { items: Quote[]; totalCount: number };
  }>(GET_QUOTES, {
    variables: { bookId, userId, skip: loadMore ? 0 : (page - 1) * 10, take: loadMore ? 4 : 10 },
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

  async function loadNextBatch() {
    if (!data || loadingMore) return;
    const skip = data.quotes.items.length;
    setLoadingMore(true);
    try {
      await fetchMore({
        variables: { skip, take: 4 },
        updateQuery: (previous, { fetchMoreResult }) => {
          // Deleting a loaded quote changes the offset while this request is in flight.
          if (!fetchMoreResult || previous.quotes.items.length !== skip) return previous;
          const loadedIds = new Set(previous.quotes.items.map((quote) => quote.id));
          const newItems = fetchMoreResult.quotes.items.filter((quote) => !loadedIds.has(quote.id));

          return {
            quotes: { ...fetchMoreResult.quotes, items: [...previous.quotes.items, ...newItems] },
          };
        },
      });
    } catch {
      message.error(translate('Could not load quotes.'));
    } finally {
      setLoadingMore(false);
    }
  }

  async function toggle(quote: Quote) {
    if (!authenticated) {
      redirectToLogin();

      return;
    }

    if (pending.includes(quote.id)) return;
    setPending((previous) => [...previous, quote.id]);
    try {
      const result = quote.hasLike
        ? await bookNoteApi.removeLike(quote.id)
        : await bookNoteApi.addLike(quote.id);
      if (isBadStatusCode(result.status)) return;
      if (loadMore) {
        const hasLike = !quote.hasLike;
        updateQuery((previous) => ({
          ...previous,
          quotes: {
            ...previous.quotes,
            items: previous.quotes.items.map((item) =>
              item.id === quote.id && item.hasLike !== hasLike
                ? { ...item, hasLike, likesCount: item.likesCount + (hasLike ? 1 : -1) }
                : item,
            ),
          },
        }));
      } else await refetch();
    } catch {
      /* The API interceptor reports errors. */
    } finally {
      setPending((previous) => previous.filter((id) => id !== quote.id));
    }
  }

  return (
    <section>
      <header className="section-heading">
        <Typography.Title level={4}>{translate('Quotes')}</Typography.Title>
      </header>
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
                  {bookId && (
                    <div>
                      <Link to={`${ROUT_PAGE_NAME.USER_PROFILE}?userId=${quote.userId}`}>
                        {quote.userName}
                      </Link>
                    </div>
                  )}
                  <p style={quoteStyle}>{quote.note}</p>
                  {!bookId && (
                    <div style={{ marginBottom: 12 }}>
                      <BookMention
                        book={{
                          id: quote.bookId,
                          title: quote.bookTitle,
                          imageDataBase64: quote.bookImageDataBase64,
                          openLibraryCoverId: quote.bookOpenLibraryCoverId,
                        }}
                      />
                    </div>
                  )}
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
                        if (loadMore) {
                          updateQuery((previous) => {
                            const items = previous.quotes.items.filter(
                              (item) => item.id !== quote.id,
                            );
                            if (items.length === previous.quotes.items.length) return previous;

                            return {
                              quotes: {
                                ...previous.quotes,
                                items,
                                totalCount: previous.quotes.totalCount - 1,
                              },
                            };
                          });
                        } else if (page > 1 && data?.quotes.items.length === 1) setPage(page - 1);
                        else void refetch();
                      }}
                    />
                  )}
                </div>
              </List.Item>
            )}
          />
          {loadMore ? (
            data &&
            data.quotes.items.length < data.quotes.totalCount && (
              <Button
                block
                icon={<DownOutlined />}
                loading={loading || loadingMore}
                onClick={() => void loadNextBatch()}
              >
                {translate('Load more')}
              </Button>
            )
          ) : (
            <Pagination
              hideOnSinglePage
              current={page}
              pageSize={10}
              total={data?.quotes.totalCount ?? 0}
              onChange={setPage}
              showSizeChanger={false}
            />
          )}
        </>
      )}
    </section>
  );
}
