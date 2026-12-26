import { ReactNode, useEffect, useRef, useState } from 'react';
import { useQuery } from '@apollo/client';
import {
  BookOutlined,
  CalendarOutlined,
  InfoCircleOutlined,
  RightOutlined,
} from '@ant-design/icons';
import { Button, Modal, Progress, Spin, Tooltip } from 'antd';
import { Link } from 'react-router-dom';
import { activeBooksStatisticApi, ActiveBookStatisticByDay } from 'api';
import { translate } from 'app/language';
import { ROUT_PAGE_NAME } from 'common/constants';
import BookCover from 'components/common/BookCover';
import { GET_BOOK_COVERS, GetBooksItem } from 'query/books';
import styles from './index.module.css';

type Props = {
  day: string;
  userId?: string;
  show: boolean;
  onClose: () => void;
  calendar?: ReactNode;
};

type Cover = Pick<GetBooksItem, 'id' | 'imageDataBase64' | 'openLibraryCoverId'>;

const numberFormat = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatGain(value: number) {
  return value < 0.05 ? '<0,1' : numberFormat.format(value);
}

function BookList({ books }: { books: ActiveBookStatisticByDay[] }) {
  const ids = books.map((book) => book.bookId).filter(Boolean);
  const { data } = useQuery<{ books: { items: Cover[] } }>(GET_BOOK_COVERS, {
    variables: { filter: { id: { in: ids } }, take: ids.length },
    skip: !ids.length,
  });
  const covers = new Map(data?.books?.items?.map((cover) => [cover.id, cover]));
  const total = books.reduce((sum, book) => sum + (book.progress ?? 0), 0);

  return (
    <>
      <div className={styles.summary}>
        <span className={styles.count}>
          {translate('Books for the day')} <strong>{books.length}</strong>
        </span>
        <span className={styles.total}>
          {translate('Total for the day')}
          <strong>
            {formatGain(total)} {translate('pp')}
          </strong>
          <Tooltip
            title={translate('Daily progress explained')}
            trigger={['hover', 'focus', 'click']}
          >
            <Button
              type="text"
              size="small"
              shape="circle"
              icon={<InfoCircleOutlined />}
              aria-label={translate('Daily progress in percentage points')}
            />
          </Tooltip>
        </span>
      </div>
      <ul className={styles.list}>
        {books.map(({ bookId, bookTitle, progress }, index) => {
          const cover = bookId ? covers.get(bookId) : undefined;
          const content = (
            <>
              <span className={styles.cover} aria-hidden="true">
                <BookCover
                  alt=""
                  imageDataBase64={cover?.imageDataBase64}
                  openLibraryCoverId={cover?.openLibraryCoverId}
                />
              </span>
              <div className={styles.details}>
                <span className={styles.bookTitle}>
                  {bookTitle || translate('Book unavailable')}
                  {bookId && <RightOutlined aria-hidden="true" />}
                </span>
                <div className={styles.gain}>
                  <Progress
                    aria-hidden="true"
                    percent={progress}
                    showInfo={false}
                    strokeColor="var(--accent)"
                    trailColor="var(--border)"
                    size="small"
                  />
                  <strong>{formatGain(progress ?? 0)}%</strong>
                </div>
              </div>
            </>
          );

          return (
            <li key={bookId ?? index}>
              {bookId ? (
                <Link className={styles.book} to={`${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${bookId}`}>
                  {content}
                </Link>
              ) : (
                <div className={styles.book}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

function DayContent({
  day,
  userId,
  onRetry,
}: Pick<Props, 'day' | 'userId'> & { onRetry: () => void }) {
  const [books, setBooks] = useState<ActiveBookStatisticByDay[]>();
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    activeBooksStatisticApi
      .getActiveBooksStatisticByDay(day, userId, controller.signal)
      .then(({ data }) => {
        if (!controller.signal.aborted)
          setBooks(data.result.filter((book) => (book.progress ?? 0) > 0));
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });

    return () => controller.abort();
  }, [day, userId]);

  if (error)
    return (
      <div className={styles.status} role="alert">
        {translate("Could not load this day's statistics.")}
        <Button onClick={onRetry}>{translate('Try again')}</Button>
      </div>
    );

  if (!books)
    return (
      <div className={styles.status} role="status">
        <Spin aria-label={translate('Loading…')} />
      </div>
    );

  if (!books.length)
    return (
      <div className={styles.status} role="status">
        <BookOutlined aria-hidden="true" />
        {translate('No reading recorded for this day')}
      </div>
    );

  return <BookList books={books} />;
}

export default function StatisticsPerDay({ day, userId, show, onClose, calendar }: Props) {
  const title = useRef<HTMLDivElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [month, date, year] = day.split('.').map(Number);
  const label =
    day &&
    new Date(Date.UTC(year, month - 1, date)).toLocaleDateString('ru-RU', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: calendar ? undefined : 'numeric',
      timeZone: 'UTC',
    });

  return (
    <Modal
      open={show}
      onCancel={onClose}
      centered
      wrapClassName={calendar ? styles.monthly : undefined}
      width={calendar ? { xs: '100%', sm: 520 } : 520}
      footer={null}
      destroyOnHidden
      title={
        calendar ? (
          <div className={styles.header} ref={title} tabIndex={-1}>
            {translate('Calendar statistics')}
          </div>
        ) : (
          <div className={styles.header} ref={title} tabIndex={-1}>
            <CalendarOutlined aria-hidden="true" className={styles.calendar} />
            <div>
              {translate('Reading for the day')}
              <div className={styles.date}>{label}</div>
            </div>
          </div>
        )
      }
    >
      {calendar}
      {calendar && (
        <h3 className={styles.selectedDate} aria-live="polite">
          {label}
        </h3>
      )}
      {show && (
        <DayContent
          key={`${day}:${userId}:${attempt}`}
          day={day}
          userId={userId}
          onRetry={() => {
            title.current?.focus();
            setAttempt((value) => value + 1);
          }}
        />
      )}
    </Modal>
  );
}
