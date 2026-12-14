import BookCover from 'components/common/BookCover';
import { translate } from 'app/language';
import React, { useState } from 'react';
import { Tooltip, Typography } from 'antd';
import { Link } from 'react-router-dom';
import { CheckOutlined, StarFilled } from '@ant-design/icons';
import { ROUT_PAGE_NAME } from 'common';
import { GetBooksItem } from 'query';
import AddActiveBook from '../../../activeBook/addActiveBook';
import titleStyles from 'components/common/bookTitle.module.css';
import styles from './index.module.css';

const { Text, Title } = Typography;
const maxVisibleAuthors = 2;

const BookOfList: React.FC<GetBooksItem> = (book) => {
  const [bookState, setBook] = useState(book);
  const bookUrl = `${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${bookState.id}`;
  const rating = bookState.averageRating?.toFixed(1) ?? '0.0';
  const authors = bookState.bookAuthors.map(({ author }) =>
    `${author.firstName} ${author.surname}`.trim(),
  );

  return (
    <article className={styles.card}>
      <Link to={bookUrl} className={styles.coverLink}>
        <BookCover
          className={styles.cover}
          imageDataBase64={bookState.imageDataBase64}
          openLibraryCoverId={bookState.openLibraryCoverId}
          alt={bookState.title}
        />
      </Link>

      <Link to={bookUrl} className={styles.titleLink} title={bookState.title}>
        <Title level={4} className={titleStyles.title}>
          {bookState.title}
        </Title>
      </Link>

      {authors.length > maxVisibleAuthors ? (
        <Tooltip title={authors.join(', ')} trigger={['hover', 'focus']}>
          <Text type="secondary" tabIndex={0}>
            {authors.slice(0, maxVisibleAuthors).join(', ')}...
          </Text>
        </Tooltip>
      ) : (
        <Text type="secondary">{authors.join(', ')}</Text>
      )}

      <div className={styles.metaRow}>
        {bookState.bookOpinionsCount ? (
          <>
            <Text strong aria-label={`${rating} ${translate('out of 5')}`}>
              <StarFilled aria-hidden="true" className={styles.star} /> {rating}
            </Text>
            <Text type="secondary" className={styles.ratingCount}>
              {bookState.bookOpinionsCount} {translate('ratings')}
            </Text>
          </>
        ) : (
          <Text type="secondary">{translate('No ratings yet')}</Text>
        )}
      </div>

      <div className={styles.footer}>
        {bookState.isActiveBook ? (
          <Text type="secondary" role="status" className={styles.membership}>
            <CheckOutlined aria-hidden="true" />
            {translate('In your books')}
          </Text>
        ) : (
          <AddActiveBook
            bookId={bookState.id}
            onAddActiveBookSuccess={() => setBook({ ...bookState, isActiveBook: true })}
          />
        )}
      </div>
    </article>
  );
};

export default BookOfList;
