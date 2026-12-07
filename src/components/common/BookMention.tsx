import { BookOutlined } from '@ant-design/icons';
import { Avatar } from 'antd';
import React from 'react';
import { Link } from 'react-router-dom';
import styles from 'components/feed/bookMention.module.css';

export default function BookMention({
  book,
  children,
}: {
  book: { id: string; title: string; imageDataBase64?: string | null };
  children?: React.ReactNode;
}) {
  return (
    <Link to={`/book?bookId=${book.id}`} aria-label={book.title} className={styles.bookMention}>
      {book.imageDataBase64 ? (
        <img
          src={`data:image/png;base64,${book.imageDataBase64}`}
          alt={book.title}
          style={{ width: 54, height: 76, objectFit: 'cover', borderRadius: 6 }}
        />
      ) : (
        <Avatar shape="square" size={80} icon={<BookOutlined />} />
      )}
      <strong>{book.title}</strong>
      {children}
    </Link>
  );
}
