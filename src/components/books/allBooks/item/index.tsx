import { watchBook } from 'components/common/sharedObserver';
import BookCover, { GoogleBooksCredit } from 'components/common/BookCover';
import { ratingUnit, translate } from 'app/language';
import React, { useEffect, useRef, useState } from 'react';
import { Tooltip } from 'antd';
import { Link } from 'react-router-dom';
import { CheckOutlined, StarFilled } from '@ant-design/icons';
import { ROUT_PAGE_NAME } from 'common';
import { GetBooksItem } from 'query';
import AddActiveBook from '../../../activeBook/addActiveBook';
import titleStyles from 'components/common/bookTitle.module.css';
import styles from './index.module.css';

const maxVisibleAuthors = 2;

const BookOfList: React.FC<{
  book: GetBooksItem;
  onAdded: (id: string) => void;
  eager?: boolean;
}> = ({ book, onAdded, eager }) => {
  const card = useRef<HTMLElement>(null);
  const [ready, setReady] = useState(() => eager || typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (ready || !card.current) return;

    return watchBook(card.current, (entry) => {
      if (entry.isIntersecting) setReady(true);
    });
  }, [ready]);

  const bookUrl = `${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${book.id}`;
  const rating = book.averageRating?.toFixed(1) ?? '0.0';
  const authors = book.bookAuthors.map(({ author }) =>
    `${author.firstName} ${author.surname}`.trim(),
  );

  return (
    <article ref={card} className={styles.card} onFocus={() => setReady(true)}>
      <div className={styles.artwork}>
        <Link to={bookUrl} className={styles.coverLink} aria-label={book.title}>
          {ready && (
            <BookCover
              className={styles.cover}
              coverUrl={book.coverUrl}
              coverPreview={book.coverPreview}
              openLibraryCoverId={book.openLibraryCoverId}
              alt={book.title}
            />
          )}
        </Link>
        <div className={styles.action} data-tour={book.isActiveBook ? undefined : 'add'}>
          {book.isActiveBook ? (
            <span role="status" className={styles.membership} title={translate('In your books')}>
              {ready && <CheckOutlined aria-hidden="true" />}
              <span>{translate('In your books')}</span>
            </span>
          ) : (
            <AddActiveBook
              compactTitle={book.title}
              available={!!book.publicEditionId}
              bookId={book.id}
              onAddActiveBookSuccess={() => onAdded(book.id)}
            />
          )}
        </div>
      </div>

      <Link to={bookUrl} className={styles.titleLink} title={book.title}>
        <h4 className={titleStyles.title}>{book.title}</h4>
      </Link>

      {authors.length > maxVisibleAuthors ? (
        <Tooltip title={authors.join(', ')} trigger={['hover', 'focus']}>
          <span className={styles.authors} tabIndex={0}>
            {authors.slice(0, maxVisibleAuthors).join(', ')}...
          </span>
        </Tooltip>
      ) : (
        <span className={styles.authors} title={authors.join(', ')}>
          {authors.join(', ')}
        </span>
      )}

      <div className={styles.metaRow}>
        {book.bookOpinionsCount ? (
          <>
            <strong aria-label={`${rating} ${translate('out of 5')}`}>
              <span aria-hidden="true" className={styles.star}>
                {ready && <StarFilled />}
              </span>{' '}
              {rating}
            </strong>
            <span>
              ({book.bookOpinionsCount}
              <span className={styles.unit}> {ratingUnit(book.bookOpinionsCount)}</span>)
            </span>
          </>
        ) : (
          <span>Нет оценок</span>
        )}
      </div>
      {book.publicEditionId && !book.isActiveBook && (
        <Link to={bookUrl}>{translate('Read now')}</Link>
      )}
      <GoogleBooksCredit coverUrl={book.coverUrl} />
    </article>
  );
};

export default React.memo(BookOfList);
