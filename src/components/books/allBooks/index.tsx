import { translate } from 'app/language';
import { Button, Empty, Input, Select, Space, Typography } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import BookOfList from './item';
import BookPagination from './pagination';
import BookListLayout from '../../common/BookListLayout';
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
import { isBookDefaultFilter, ROUT_PAGE_NAME } from 'common';
import { useNavigate } from 'react-router-dom';
import styles from './index.module.css';

const { Title } = Typography;

const AllBooks: React.FC<React.PropsWithChildren> = ({ children }) => {
  const bookFilter = useAppSelector(bookSelectors.filter);
  const sort = useAppSelector(bookSelectors.sort);
  const pageSize = useAppSelector(bookSelectors.pageSize);
  const paginationSkip = useAppSelector(bookSelectors.paginationSkip);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [books, setBooks] = useState<GetBooksItem[]>();
  const [total, setTotal] = useState(0);

  const requestButton = React.useRef<HTMLButtonElement>(null);
  const wasOpen = React.useRef(false);
  useEffect(() => {
    if (wasOpen.current && !children) requestButton.current?.focus();
    wasOpen.current = Boolean(children);
  }, [children]);

  const navigate = useNavigate();
  const dispatch = useAppDispatch();

  const [getBooks] = useLazyQuery<GetBooks>(GET_BOOKS, {
    fetchPolicy: 'network-only',
  });

  const variables = useMemo(
    () => ({
      skip: paginationSkip,
      take: pageSize,
      search: bookFilter.bookTitle,
      sort,
      averageRatingFrom: bookFilter.averageRatingFrom,
      averageRatingTo: bookFilter.averageRatingTo,
      filter: {
        and: [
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
          aria-label={translate('Search books by title, author, or ISBN')}
          placeholder={translate('Search books by title, author, or ISBN')}
          defaultValue={bookFilter.bookTitle ?? undefined}
          key={bookFilter.bookTitle ?? ''}
          onSearch={(bookTitle) =>
            dispatch(updateBookFilter({ ...bookFilter, bookTitle: bookTitle.trim() || undefined }))
          }
          allowClear
          enterButton={translate('Search')}
        />
        <BookFilter />
        <Button
          ref={requestButton}
          aria-haspopup="dialog"
          onClick={() => navigate(ROUT_PAGE_NAME.REQUEST_BOOK, { state: { fromLibrary: true } })}
        >
          Нет моей книги
        </Button>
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
      {children}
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
          <BookListLayout list="catalog">
            {books.map((item) => (
              <BookOfList
                key={item.id}
                book={item}
                onAdded={() =>
                  setBooks((current) =>
                    current?.map((book) =>
                      book.id === item.id ? { ...book, isActiveBook: true } : book,
                    ),
                  )
                }
              />
            ))}
          </BookListLayout>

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
