import { translate } from 'app/language';
import { Button, Empty, Input, Select, Space, Typography } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import BookOfList from './item';
import BookPagination from './pagination';
import YandexAd from '../../common/YandexAd';
import { FrownOutlined } from '@ant-design/icons';
import { useLazyQuery } from '@apollo/client';
import { GetBooks, GetBooksItem, GET_BOOKS } from 'query';
import BookFilter from './filter';
import {
  updateBookTotalCount,
  updateBookPageNumber,
  updateBookFilter,
  updateBookSort,
  clearBookFilter,
  bookSelectors,
  useAppDispatch,
  useAppSelector,
} from 'store';
import { CustomSpin } from 'commonComponents';
import { isBookDefaultFilter } from 'common';
import styles from './index.module.css';

const { Title } = Typography;

const AllBooks: React.FC = () => {
  const bookFilter = useAppSelector(bookSelectors.filter);
  const sort = useAppSelector(bookSelectors.sort);
  const pageSize = useAppSelector(bookSelectors.pageSize);
  const paginationSkip = useAppSelector(bookSelectors.paginationSkip);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [books, setBooks] = useState<GetBooksItem[]>();
  const [total, setTotal] = useState(0);

  const dispatch = useAppDispatch();

  const [getBooks] = useLazyQuery<GetBooks>(GET_BOOKS, {
    fetchPolicy: 'network-only',
  });

  const variables = useMemo(
    () => ({
      skip: paginationSkip,
      take: pageSize,
      sort,
      averageRatingFrom: bookFilter.averageRatingFrom,
      averageRatingTo: bookFilter.averageRatingTo,
      filter: {
        and: [
          {
            or: !bookFilter.bookTitle
              ? undefined
              : [
                  { title: { contains: bookFilter.bookTitle } },
                  {
                    bookAuthors: {
                      some: { author: { firstName: { contains: bookFilter.bookTitle } } },
                    },
                  },
                  {
                    bookAuthors: {
                      some: { author: { surname: { contains: bookFilter.bookTitle } } },
                    },
                  },
                ],
          },
          {
            bookAuthors: bookFilter.author
              ? { some: { author: { id: { eq: bookFilter.author.value } } } }
              : undefined,
          },
          {
            bookCategories: !bookFilter.categories.length
              ? undefined
              : {
                  some: {
                    category: {
                      or: bookFilter.categories.map((c) => ({ id: { eq: c.value } })),
                    },
                  },
                },
          },
        ],
      },
    }),
    [paginationSkip, pageSize, bookFilter, sort],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    getBooks({ variables })
      .then((res) => {
        if (!active) return;
        if (res.error) throw res.error;
        const totalCount = res.data?.books.totalCount ?? 0;
        setTotal(totalCount);
        dispatch(updateBookTotalCount(totalCount));
        const lastPage = Math.max(1, Math.ceil(totalCount / pageSize));
        if (paginationSkip >= lastPage * pageSize) {
          dispatch(updateBookPageNumber(lastPage));

          return;
        }

        setBooks(res.data?.books.items);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setError(true);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [getBooks, dispatch, variables, attempt, pageSize, paginationSkip]);

  return (
    <Space direction="vertical" size={24} style={{ width: '100%' }}>
      <div>
        <Title level={2} style={{ margin: 0 }}>
          {translate('Explore the library')}
        </Title>
      </div>

      <div className={styles.toolbar}>
        <Input.Search
          aria-label={translate('Search books by title or author')}
          placeholder={translate('Search books by title or author')}
          defaultValue={bookFilter.bookTitle ?? undefined}
          key={bookFilter.bookTitle ?? ''}
          onSearch={(bookTitle) =>
            dispatch(updateBookFilter({ ...bookFilter, bookTitle: bookTitle || undefined }))
          }
          allowClear
          enterButton={translate('Search')}
        />
        <BookFilter />
        <Select
          aria-label={translate('Sort by')}
          value={sort}
          onChange={(value) => dispatch(updateBookSort(value))}
          popupMatchSelectWidth={false}
          options={[
            { value: 'NEWEST', label: translate('Newest first') },
            { value: 'OLDEST', label: translate('Oldest first') },
            { value: 'POPULAR', label: translate('Most readers') },
          ]}
        />
      </div>
      <div className={styles.filters}>
        {bookFilter.author && (
          <Button onClick={() => dispatch(updateBookFilter({ ...bookFilter, author: undefined }))}>
            {bookFilter.author.label} ×
          </Button>
        )}
        {bookFilter.categories.map((category) => (
          <Button
            key={category.value}
            onClick={() =>
              dispatch(
                updateBookFilter({
                  ...bookFilter,
                  categories: bookFilter.categories.filter((item) => item.value !== category.value),
                }),
              )
            }
          >
            {category.label} ×
          </Button>
        ))}
        {(bookFilter.averageRatingFrom !== 0 || bookFilter.averageRatingTo !== 5) && (
          <Button
            onClick={() =>
              dispatch(
                updateBookFilter({ ...bookFilter, averageRatingFrom: 0, averageRatingTo: 5 }),
              )
            }
          >
            {translate('Rating')}: {bookFilter.averageRatingFrom}–{bookFilter.averageRatingTo} ×
          </Button>
        )}
        {!isBookDefaultFilter(bookFilter) && (
          <Button onClick={() => dispatch(clearBookFilter())}>{translate('Clear filters')}</Button>
        )}
        {!loading && !error && (
          <span>
            {translate('Results')}: {total}
          </span>
        )}
      </div>

      {loading && !books?.length ? (
        <CustomSpin loading />
      ) : error ? (
        <Empty description={translate('Could not load books.')}>
          <Button onClick={() => setAttempt(attempt + 1)}>{translate('Try again')}</Button>
        </Empty>
      ) : books?.length ? (
        <>
          <div className={styles.catalog}>
            <div className={styles.shelf}>
              {books.map((b) => (
                <BookOfList
                  key={b.id}
                  book={b}
                  onAdded={() =>
                    setBooks((current) =>
                      current?.map((book) =>
                        book.id === b.id ? { ...book, isActiveBook: true } : book,
                      ),
                    )
                  }
                />
              ))}
            </div>
            <div className={styles.ad}>
              <YandexAd blockId="R-A-20647493-1" />
              {books.length > 2 && <YandexAd blockId="R-A-20647493-4" placement="catalog-bottom" />}
            </div>
          </div>

          <BookPagination />
          {loading && <CustomSpin loading />}
        </>
      ) : (
        <Empty
          description={
            isBookDefaultFilter(bookFilter)
              ? translate('No books available')
              : translate('No books match your filters')
          }
          image={React.createElement(FrownOutlined)}
        >
          {!isBookDefaultFilter(bookFilter) && (
            <Button onClick={() => dispatch(clearBookFilter())}>
              {translate('Clear filters')}
            </Button>
          )}
        </Empty>
      )}
    </Space>
  );
};

export default AllBooks;
