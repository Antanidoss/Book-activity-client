import { useEffect, useState } from 'react';
import { gql, useQuery } from '@apollo/client';
import { Button, Collapse, Progress } from 'antd';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { translate } from 'app/language';
import Quotes from 'components/common/Quotes';
import { readerApi } from 'components/reader/api';
import { GET_BOOK_OPINION_BY_USER_ID } from 'query';
import styles from './statistics.module.css';

const COUNTS = gql`
  query BookCounts($bookId: UUID!, $userId: UUID!, $activeBookId: UUID!, $own: Boolean!) {
    quotes(bookId: $bookId, userId: $userId, take: 1) {
      totalCount
    }
    bookNotes(
      userId: $userId
      where: { activeBookId: { eq: $activeBookId }, isQuote: { eq: false } }
      take: 1
    ) @include(if: $own) {
      totalCount
    }
  }
`;

type Book = {
  bookId: string;
  activeBookId?: string;
  readingPercentage?: number;
  dailyProgress?: Array<{ date: string; progress: number }>;
};
type Props = { book: Book; userId: string; isOwner: boolean };
export default function BookStatistics(props: Props) {
  if (
    !props.book.activeBookId ||
    typeof props.book.readingPercentage !== 'number' ||
    !Number.isFinite(props.book.readingPercentage) ||
    !Array.isArray(props.book.dailyProgress)
  ) {
    return (
      <p role="alert">
        {translate('Book details are unavailable. Update and restart the server.')}
      </p>
    );
  }

  return (
    <BookDetails
      {...props}
      book={{
        ...props.book,
        activeBookId: props.book.activeBookId,
        readingPercentage: props.book.readingPercentage,
        dailyProgress: props.book.dailyProgress,
      }}
    />
  );
}

function BookDetails({
  book,
  userId,
  isOwner,
}: {
  book: Book & {
    activeBookId: string;
    readingPercentage: number;
    dailyProgress: Array<{ date: string; progress: number }>;
  };
  userId: string;
  isOwner: boolean;
}) {
  const [showQuotes, setShowQuotes] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [readerNoteCount, setReaderNoteCount] = useState<number>();
  const [notesError, setNotesError] = useState(false);
  const { data, loading, error, refetch } = useQuery<{
    quotes: { totalCount: number };
    bookNotes?: { totalCount: number };
  }>(COUNTS, {
    variables: { bookId: book.bookId, userId, activeBookId: book.activeBookId, own: isOwner },
    fetchPolicy: 'network-only',
  });
  const review = useQuery<{
    bookOpinions: { items: Array<{ grade: number; description: string }> };
  }>(GET_BOOK_OPINION_BY_USER_ID, {
    variables: { bookId: book.bookId, userId },
    fetchPolicy: 'network-only',
  });
  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    setReaderNoteCount(undefined);
    setNotesError(false);
    readerApi
      .notes(book.activeBookId)
      .then((notes) => {
        if (active) setReaderNoteCount(notes.length);
      })
      .catch(() => {
        if (active) setNotesError(true);
      });

    return () => {
      active = false;
    };
  }, [book.activeBookId, isOwner]);
  const opinion = review.data?.bookOpinions.items[0];
  const hasQuotes = (data?.quotes.totalCount ?? 0) > 0;
  useEffect(() => {
    if (!loading && !error && data && !hasQuotes) setShowQuotes(false);
  }, [data, error, hasQuotes, loading]);
  const daily = (book.dailyProgress ?? []).map((item) => ({
    ...item,
    progress: Math.round(item.progress * 10) / 10,
  }));

  return (
    <div className={styles.bookStats}>
      <div className={styles.bookSummary}>
        <div className={styles.bookMetric}>
          <p>
            {translate('Read:')} {book.readingPercentage.toFixed(1)}%{' '}
            {book.readingPercentage >= 100 && `— ${translate('Completed')}`}
          </p>
          <Progress
            className={styles.bookProgress}
            percent={book.readingPercentage}
            showInfo={false}
            strokeColor="#5a8ef5"
            size="small"
          />
        </div>
        <div className={styles.bookMetric}>
          {loading ? (
            <p>{translate('Loading...')}</p>
          ) : error ? (
            <p>{translate('Could not load book statistics.')}</p>
          ) : (
            <p>
              {translate('Quotes:')} {data?.quotes.totalCount ?? 0}{' '}
              {hasQuotes && (
                <Button type="link" onClick={() => setShowQuotes(!showQuotes)}>
                  {translate(showQuotes ? 'Hide quotes' : 'View quotes')}
                </Button>
              )}
            </p>
          )}
        </div>
        {isOwner && (
          <div className={styles.bookMetric}>
            <p>
              {translate('Notes:')}{' '}
              {notesError || error
                ? translate('Could not load notes.')
                : readerNoteCount === undefined || loading
                  ? translate('Loading...')
                  : (data?.bookNotes?.totalCount ?? 0) + readerNoteCount}
            </p>
          </div>
        )}
        <div className={styles.bookMetric}>
          {review.loading ? (
            <p>{translate('Loading...')}</p>
          ) : review.error ? (
            <p>{translate('Could not load review.')}</p>
          ) : (
            <p>
              {translate('Review:')} {translate(opinion ? 'Written' : 'Not written')}{' '}
              {opinion && (
                <Button type="link" onClick={() => setShowReview(!showReview)}>
                  {translate(showReview ? 'Hide review' : 'View review')}
                </Button>
              )}
            </p>
          )}
        </div>
      </div>
      {showQuotes && hasQuotes && (
        <Quotes bookId={book.bookId} userId={userId} onDeleted={() => void refetch()} />
      )}
      {showReview && opinion && (
        <p>
          {opinion.grade}/5{opinion.description && ` — ${opinion.description}`}
        </p>
      )}
      <div className={styles.chartPanel}>
        <h4 className={styles.sectionTitle}>{translate('Reading by day')}</h4>
        {daily.length ? (
          <>
            <div className={styles.chart} aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={daily}>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis
                    stroke="var(--muted)"
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                  />
                  <YAxis
                    stroke="var(--muted)"
                    tickLine={false}
                    axisLine={false}
                    fontSize={11}
                    width={35}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                    }}
                    cursor={{ fill: 'var(--tint)' }}
                  />
                  <Bar
                    dataKey="progress"
                    fill="#5a8ef5"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={40}
                    name={translate('Progress')}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <Collapse
              ghost
              items={[
                {
                  key: 'days',
                  label: translate('Show chart data'),
                  children: (
                    <table className={styles.dataTable}>
                      <tbody>
                        {daily.map((item) => (
                          <tr key={item.date}>
                            <th scope="row">{item.date}</th>
                            <td>{item.progress.toFixed(1)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ),
                },
              ]}
            />
          </>
        ) : (
          <p className={styles.description}>{translate('No recorded progress for this book.')}</p>
        )}
      </div>
    </div>
  );
}
