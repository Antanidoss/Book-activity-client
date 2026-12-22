import BookCover from 'components/common/BookCover';
import { translate } from 'app/language';
import React from 'react';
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

const BookOfList: React.FC<{ book: GetBooksItem; onAdded: () => void }> = ({ book, onAdded }) => {
  const bookUrl = `${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${book.id}`;
  const rating = book.averageRating?.toFixed(1) ?? '0.0';
  const authors = book.bookAuthors.map(({ author }) =>
    `${author.firstName} ${author.surname}`.trim(),
  );

  return (
    <article className={styles.card}>
      <div className={styles.artwork}>
        <Link to={bookUrl} className={styles.coverLink}>
          <BookCover
            className={styles.cover}
            imageDataBase64={book.imageDataBase64}
            openLibraryCoverId={book.openLibraryCoverId}
            alt={book.title}
          />
        </Link>
        <div className={styles.action} data-tour={book.isActiveBook ? undefined : 'add'}>
          {book.isActiveBook ? (
            <span role="status" className={styles.membership} title={translate('In your books')}>
              <CheckOutlined aria-hidden="true" />
              <span>{translate('In your books')}</span>
            </span>
          ) : (
            <AddActiveBook
              compactTitle={book.title}
              bookId={book.id}
              onAddActiveBookSuccess={onAdded}
            />
          )}
        </div>
      </div>

      <Link to={bookUrl} className={styles.titleLink} title={book.title}>
        <Title level={4} className={titleStyles.title}>
          {book.title}
        </Title>
      </Link>

      {authors.length > maxVisibleAuthors ? (
        <Tooltip title={authors.join(', ')} trigger={['hover', 'focus']}>
          <Text className={styles.authors} type="secondary" tabIndex={0}>
            {authors.slice(0, maxVisibleAuthors).join(', ')}...
          </Text>
        </Tooltip>
      ) : (
        <Text className={styles.authors} title={authors.join(', ')} type="secondary">
          {authors.join(', ')}
        </Text>
      )}

      <div className={styles.metaRow}>
        {book.bookOpinionsCount ? (
          <>
            <Text strong aria-label={`${rating} ${translate('out of 5')}`}>
              <StarFilled aria-hidden="true" className={styles.star} /> {rating}
            </Text>
            <Text type="secondary">
              ({book.bookOpinionsCount}
              <span className={styles.unit}> {translate('ratings')}</span>)
            </Text>
          </>
        ) : (
          <Text type="secondary">Нет оценок</Text>
        )}
      </div>
    </article>
  );
};

export default BookOfList;
