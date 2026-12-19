import BookCover from 'components/common/BookCover';
import React from 'react';
import { Card, Typography } from 'antd';
import { Link } from 'react-router-dom';
import { ROUT_PAGE_NAME } from 'common';
import titleStyles from 'components/common/bookTitle.module.css';
import styles from './item/index.module.css';

const { Title } = Typography;

const BookCard: React.FC<{
  book: {
    id: string;
    title: string;
    imageDataBase64: string | null;
    openLibraryCoverId?: number | null;
  };
  compact?: boolean;
  children?: React.ReactNode;
}> = ({ book, children, compact }) => {
  const bookUrl = `${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${book.id}`;

  return (
    <Card
      className={compact ? styles.card + ' ' + styles.compact : styles.card}
      cover={
        Boolean(book.imageDataBase64 || book.openLibraryCoverId) && (
          <Link to={bookUrl} className={styles.coverLink}>
            <BookCover
              className={styles.cover}
              imageDataBase64={book.imageDataBase64}
              openLibraryCoverId={book.openLibraryCoverId}
              alt={book.title}
            />
          </Link>
        )
      }
    >
      <Link to={bookUrl}>
        <Title level={4} ellipsis={{ rows: 2 }} className={titleStyles.title}>
          {book.title}
        </Title>
      </Link>
      {children}
    </Card>
  );
};

export default BookCard;
