import BookCover from 'components/common/BookCover';
import { BookOutlined } from '@ant-design/icons';
import { Avatar } from 'antd';
import React from 'react';
import { Link } from 'react-router-dom';
import styles from 'components/feed/bookMention.module.css';

export default function BookMention({
  book,
  children,
  preview = false,
}: {
  book: {
    id: string;
    title: string;
    personalCoverUrl?: string | null;
    coverUrl?: string | null;
    openLibraryCoverId?: number | null;
  };
  children?: React.ReactNode;
  preview?: boolean;
}) {
  const content = (
    <>
      <BookCover
        personalCoverUrl={book.personalCoverUrl}
        coverUrl={book.coverUrl}
        openLibraryCoverId={book.openLibraryCoverId}
        alt={book.title}
        style={{ width: 54, height: 76, objectFit: 'cover', borderRadius: 6 }}
        fallback={<Avatar shape="square" size={80} icon={<BookOutlined />} />}
      />
      <strong>{book.title}</strong>
      {children}
    </>
  );

  return preview ? (
    <div className={styles.bookMention}>{content}</div>
  ) : (
    <Link to={`/book?bookId=${book.id}`} aria-label={book.title} className={styles.bookMention}>
      {content}
    </Link>
  );
}
