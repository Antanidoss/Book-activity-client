import { gql, useQuery } from '@apollo/client';
import { Button, Spin } from 'antd';
import { Link, type To } from 'react-router-dom';
import { formatBookCount, translate } from 'app/language';
import BookMention from 'components/common/BookMention';
import { ProfilePosts } from 'components/feed';
import type { ProfileBook } from 'query/users/models';
import { useRefreshShelves } from './ProfileBooks';
import styles from './index.module.css';

const overview = gql`
  query ProfileOverview($userId: UUID!) {
    reading: activeBooks(userId: $userId, completed: false, skip: 0, take: 3, order: { id: ASC }) {
      totalCount
      items {
        book {
          id
          title
          coverUrl
          personalCoverUrl
          openLibraryCoverId
        }
      }
    }
    finished: activeBooks(userId: $userId, completed: true, skip: 0, take: 1) {
      totalCount
    }
    profileReviews(userId: $userId, skip: 0, take: 1) {
      items {
        bookTitle
        grade
        description
      }
    }
    quotes(userId: $userId, skip: 0, take: 1) {
      items {
        bookTitle
        note
      }
    }
  }
`;

type Overview = {
  reading: { totalCount: number; items: { book: ProfileBook }[] };
  finished: { totalCount: number };
  profileReviews: { items: { bookTitle: string; grade: number; description: string }[] };
  quotes: { items: { bookTitle: string; note: string }[] };
};

export default function ProfileOverview({
  userId,
  books,
  reviews,
  quotes,
}: {
  userId: string;
  books: To;
  reviews: To;
  quotes: To;
}) {
  const { data, loading, error, refetch } = useQuery<Overview>(overview, {
    variables: { userId },
    fetchPolicy: 'no-cache',
  });
  useRefreshShelves(refetch, loading, !!error || !data);
  if (loading) return <Spin />;
  if (error || !data)
    return (
      <div role="alert">
        Не удалось загрузить обзор.{' '}
        <Button onClick={() => void refetch()}>{translate('Try again')}</Button>
      </div>
    );

  const { reading, finished } = data;
  const review = data.profileReviews.items[0];
  const quote = data.quotes.items[0];

  return (
    <>
      <section className={styles.reading}>
        <div className={styles.readingHeader}>
          <h3>{reading.totalCount ? translate('Currently reading') : 'Книги'}</h3>
          <Link to={books}>
            {finished.totalCount
              ? 'Прочитано · ' + formatBookCount(finished.totalCount)
              : 'Все полки'}
          </Link>
        </div>
        {reading.items.length ? (
          <div className={styles.currentBooks}>
            {reading.items.map(({ book }) => (
              <BookMention key={book.id} book={book} />
            ))}
          </div>
        ) : (
          <p>На полке «Сейчас читает» пока нет книг.</p>
        )}
        {reading.totalCount > reading.items.length && (
          <Link to={books}>Все книги в процессе чтения ({reading.totalCount})</Link>
        )}
      </section>
      <div className={styles.latestPost}>
        <ProfilePosts userId={userId} preview />
      </div>
      {review && (
        <Link className={styles.excerpt} to={reviews}>
          <span>Последний отзыв</span>
          <strong>
            {review.bookTitle} · ★ {review.grade}/5
          </strong>
          {review.description && <p>{review.description}</p>}
        </Link>
      )}
      {quote && (
        <Link className={styles.excerpt} to={quotes}>
          <span>Последняя цитата</span>
          <blockquote>{quote.note}</blockquote>
          <strong>{quote.bookTitle}</strong>
        </Link>
      )}
    </>
  );
}
