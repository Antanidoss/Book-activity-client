import { useState } from 'react';
import { useQuery } from '@apollo/client';
import { DownOutlined } from '@ant-design/icons';
import { Button, List, Rate, Typography, message } from 'antd';
import { translate } from 'app/language';
import BookMention from 'components/common/BookMention';
import ReviewActions from 'components/bookOpinion/ReviewActions';
import {
  GET_PROFILE_REVIEWS,
  GET_BOOK_OPINION_BY_USER_ID,
  GetBookOpinionByUserId,
  ProfileReview,
  Review,
} from 'query/bookOpinions';
import { userSelectors, useAppSelector } from 'store';

const pageSize = 4;

export default function ProfileReviews({
  userId,
  onChanged,
}: {
  userId: string;
  onChanged?: () => void;
}) {
  const isOwner = useAppSelector(userSelectors.userId) === userId;
  const [loadingMore, setLoadingMore] = useState(false);
  const { client, data, loading, error, refetch, fetchMore, updateQuery } = useQuery<{
    profileReviews: { items: ProfileReview[]; totalCount: number };
  }>(GET_PROFILE_REVIEWS, {
    variables: { userId, skip: 0, take: pageSize },
    fetchPolicy: 'network-only',
  });
  const reviews = data?.profileReviews;

  async function loadMore() {
    if (!reviews || loadingMore) return;
    const skip = reviews.items.length;
    let shifted = false;
    setLoadingMore(true);
    try {
      await fetchMore({
        variables: { skip },
        updateQuery: (previous, { fetchMoreResult }) => {
          const items = previous.profileReviews.items;
          if (!fetchMoreResult || items.length !== skip) return previous;
          const next = fetchMoreResult.profileReviews;
          const ids = new Set(items.map((item) => item.id));
          shifted =
            next.totalCount !== previous.profileReviews.totalCount ||
            next.items.some((item) => ids.has(item.id)) ||
            !next.items.length;
          if (shifted) return previous;

          return {
            profileReviews: {
              ...next,
              items: [...items, ...next.items],
            },
          };
        },
      });
      if (shifted) await refetch();
    } catch {
      message.error(translate('Could not load reviews.'));
    } finally {
      setLoadingMore(false);
    }
  }

  function changeReview({ id, bookId }: ProfileReview, updated: Review | null) {
    // A reader can have the same review expanded in their book statistics.
    client.cache.updateQuery<GetBookOpinionByUserId>(
      { query: GET_BOOK_OPINION_BY_USER_ID, variables: { bookId, userId } },
      (current) => {
        const opinion = current?.bookOpinions.items[0];
        if (!current || opinion?.id !== id) return current;
        const items = updated
          ? [{ ...opinion, grade: updated.grade, description: updated.description }]
          : [];

        return { bookOpinions: { ...current.bookOpinions, items } };
      },
    );

    const loadRemaining = !updated && reviews?.items.length === 1 && reviews.totalCount > 1;
    updateQuery(({ profileReviews }) => {
      const items = updated
        ? profileReviews.items.map((item) => (item.id === id ? { ...item, ...updated } : item))
        : profileReviews.items.filter((item) => item.id !== id);

      return {
        profileReviews: {
          ...profileReviews,
          items,
          totalCount: updated ? profileReviews.totalCount : profileReviews.totalCount - 1,
        },
      };
    });
    onChanged?.();
    if (loadRemaining) void refetch();
  }

  return (
    <section>
      <header className="section-heading">
        <Typography.Title level={4}>Отзывы на книги</Typography.Title>
      </header>
      {error ? (
        <div role="alert">
          {translate('Could not load reviews.')}{' '}
          <Button onClick={() => void refetch()}>{translate('Try again')}</Button>
        </div>
      ) : (
        <>
          <List
            loading={loading}
            locale={{ emptyText: reviews?.totalCount ? null : translate('No reviews yet.') }}
            dataSource={reviews?.items}
            rowKey="id"
            renderItem={(review) => (
              <List.Item>
                <div style={{ width: '100%', minWidth: 0 }}>
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      marginBottom: review.description ? 0 : 12,
                    }}
                  >
                    <Rate disabled allowHalf value={review.grade} style={{ fontSize: 16 }} />
                    {isOwner && (
                      <ReviewActions
                        review={review}
                        onChanged={(updated) => changeReview(review, updated)}
                      />
                    )}
                  </div>
                  {review.description && (
                    <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                      {review.description}
                    </p>
                  )}
                  <BookMention
                    book={{
                      id: review.bookId,
                      title: review.bookTitle,
                      coverUrl: review.bookCoverUrl,
                      openLibraryCoverId: review.bookOpenLibraryCoverId,
                    }}
                  />
                </div>
              </List.Item>
            )}
          />
          {reviews && reviews.items.length < reviews.totalCount && (
            <Button block loading={loadingMore} icon={<DownOutlined />} onClick={loadMore}>
              {translate('Load more')}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
