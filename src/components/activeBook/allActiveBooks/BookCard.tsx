import BookCoverLink from './BookCoverLink';
import { watchBook } from 'components/common/sharedObserver';
import React, { useEffect, useRef, useState } from 'react';
import { Card } from 'antd';
import { Link } from 'react-router-dom';
import { ROUT_PAGE_NAME } from 'common';
import type { ProfileBook } from 'query/users/models';
import titleStyles from 'components/common/bookTitle.module.css';
import styles from './item/index.module.css';

const BookCard: React.FC<{
  book: ProfileBook;
  compact?: boolean;
  children?: React.ReactNode;
}> = ({ book, children, compact }) => {
  const bookUrl = `${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${book.id}`;

  const card = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (ready || !card.current) return;

    return watchBook(card.current, (entry) => {
      if (entry.isIntersecting) setReady(true);
    });
  }, [ready]);

  return (
    <Card
      ref={card}
      onFocusCapture={() => setReady(true)}
      className={compact ? styles.card + ' ' + styles.compact : styles.card}
      cover={
        Boolean(book.personalCoverUrl || book.coverUrl || book.openLibraryCoverId) && (
          <BookCoverLink book={book} className={styles.coverLink} coverClassName={styles.cover} />
        )
      }
    >
      <Link to={bookUrl} title={book.title}>
        <h4 className={titleStyles.title}>{book.title}</h4>
      </Link>
      {ready ? children : <div aria-hidden style={{ height: 72 }} />}
    </Card>
  );
};

export default BookCard;
