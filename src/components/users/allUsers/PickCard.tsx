import { useState } from 'react';
import { Button, Modal, Progress } from 'antd';
import { Link } from 'react-router-dom';
import { formatReaderCount, translate } from 'app/language';
import { ROUT_PAGE_NAME } from 'common';
import BookCover from 'commonComponents/BookCover';
import type { ProfileBook, ReaderPick, ReaderSection } from 'query';
import { Dismiss, Follow, Profile, OnFollow } from './Reader';
import styles from './index.module.css';

type Actions = {
  onFollow: OnFollow;
  onDismiss: (id: string) => void;
};

function Book({ book, showTitle }: { book: ProfileBook; showTitle?: boolean }) {
  return (
    <Link
      className={styles.book}
      title={book.title}
      to={`${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${book.id}`}
    >
      <BookCover
        className={styles.cover}
        imageDataBase64={book.imageDataBase64}
        openLibraryCoverId={book.openLibraryCoverId}
        alt={showTitle ? '' : book.title}
      />
      {showTitle && book.title}
    </Link>
  );
}

function reason(kind: ReaderSection['kind'], item: ReaderPick) {
  if (kind === 'CIRCLE') return `${translate('Mutual follows')}: ${item.mutualCount}`;
  if (kind === 'DISCOVER') return translate('New books for you');
  if (item.sharedCategory) return `${translate('Shared category')} «${item.sharedCategory}».`;
  if (!item.commonCount) return translate('Related books');

  return translate(item.similarRatings ? 'Similar grades' : 'Shared books');
}

function grade(value: number | null) {
  return value == null ? '—' : `${value.toLocaleString('ru')} ★`;
}

export function PickCard({
  item,
  kind,
  onFollow,
  onDismiss,
}: Actions & {
  item: ReaderPick;
  kind: ReaderSection['kind'];
}) {
  const [open, setOpen] = useState(false);
  const { reader, match, books, commonCount, similarRatings } = item;
  const header = (
    <div className={styles.row}>
      <Profile reader={reader} />
      {match != null && (
        <span title={translate('Taste match')} className={styles.match}>
          {match}%
        </span>
      )}
      <Dismiss reader={reader} onDismiss={onDismiss} />
    </div>
  );
  const follow = <Follow reader={reader} onFollow={onFollow} />;
  const discover = kind === 'DISCOVER';
  const compare = !discover && books.length > 0;

  return (
    <article className={styles.card}>
      {header}
      <div>{reason(kind, item)}</div>
      <div className={discover ? styles.discover : styles.books}>
        {books.slice(0, 3).map(({ book, grade: rating }) =>
          discover ? (
            <div className={styles.row} key={book.id}>
              <Book book={book} showTitle />
              <span className={styles.grade}>{grade(rating)}</span>
            </div>
          ) : (
            <Book key={book.id} book={book} />
          ),
        )}
        {!discover && commonCount > 0 && (
          <div>
            <strong>{formatReaderCount(commonCount, 'common')}</strong>
            <small>{formatReaderCount(similarRatings, 'ratings')}</small>
          </div>
        )}
      </div>
      <div className={styles.actions}>
        {follow}
        {compare && <Button onClick={() => setOpen(true)}>{translate('Compare')}</Button>}
      </div>
      {open && (
        <Modal
          open
          title={translate('Compare tastes')}
          footer={null}
          onCancel={() => setOpen(false)}
        >
          <div className={styles.section}>
            {header}
            <div>{reason(kind, item)}</div>
            <table className={styles.ratings}>
              <thead>
                <tr>
                  <th>{translate('Common book ratings')}</th>
                  <th>{translate('You')}</th>
                  <th>{reader.firstName || reader.userName}</th>
                </tr>
              </thead>
              <tbody>
                {books.map(({ book, grade: theirs, myGrade }) => (
                  <tr key={book.id}>
                    <td>
                      <Book book={book} showTitle />
                    </td>
                    <td>{grade(myGrade)}</td>
                    <td>{grade(theirs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {follow}
          </div>
        </Modal>
      )}
    </article>
  );
}

export function Together({
  items,
  books,
  selected,
  onSelect,
  onFollow,
  onDismiss,
}: Actions & {
  items: ReaderPick[];
  books: ProfileBook[];
  selected: ProfileBook;
  onSelect: (id: string) => void;
}) {
  const mine = items[0].myProgress;

  return (
    <>
      {books.length > 1 && (
        <div className={styles.options}>
          {books.map((book) => (
            <Button
              key={book.id}
              shape="round"
              aria-pressed={book.id === selected.id}
              type={book.id === selected.id ? 'primary' : 'default'}
              onClick={() => onSelect(book.id)}
            >
              {book.title}
            </Button>
          ))}
        </div>
      )}
      <div className={styles.reading}>
        <div className={styles.current}>
          <Book book={selected} showTitle />
          {mine != null && (
            <>
              <span>
                {translate('Your reading progress')} {mine}%
              </span>
              <Progress percent={mine} size="small" showInfo={false} />
            </>
          )}
        </div>
        <div>
          {items.map(({ reader, progress }) => (
            <div className={styles.line} key={reader.id}>
              <Profile reader={reader} />
              {progress != null && (
                <Progress className={styles.progress} percent={progress} size="small" />
              )}
              <Follow reader={reader} onFollow={onFollow} />
              <Dismiss reader={reader} onDismiss={onDismiss} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
