import { Button, Empty, Input, Space, Typography } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import BookOfList from './item';
import BookPagination from './pagination';
import { FrownOutlined } from '@ant-design/icons';
import { useLazyQuery } from '@apollo/client';
import { GetBooks, GetBooksItem, GET_BOOKS } from 'query';
import BookFilter from './filter';
import {
  updateBookTotalCount,
  updateBookFilter,
  clearBookFilter,
  bookSelectors,
  useAppDispatch,
  useAppSelector,
} from 'store';
import { CustomSpin } from 'commonComponents';
import { isBookDefaultFilter } from 'common';
import styles from './index.module.css';

const { Paragraph, Title } = Typography;

const AllBooks: React.FC = () => {
  const bookFilter = useAppSelector(bookSelectors.filter);
  const pageSize = useAppSelector(bookSelectors.pageSize);
  const paginationSkip = useAppSelector(bookSelectors.paginationSkip);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [books, setBooks] = useState<GetBooksItem[]>();

  const dispatch = useAppDispatch();

  const [getBooks] = useLazyQuery<GetBooks>(GET_BOOKS, {
    fetchPolicy: 'network-only',
  });

  const variables = useMemo(
    () => ({
      skip: paginationSkip,
      take: pageSize,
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
    [paginationSkip, pageSize, bookFilter],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    getBooks({ variables })
      .then((res) => {
        if (!active) return;
        if (res.error) throw res.error;
        setBooks(res.data?.books.items);
        setLoading(false);
        dispatch(updateBookTotalCount(res.data?.books.totalCount ?? 0));
      })
      .catch(() => {
        if (!active) return;
        setError(true);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [getBooks, dispatch, variables, attempt]);

  return (
    <Space direction="vertical" size={24} style={{ width: '100%' }}>
      <div className="page-card" style={{ padding: 28 }}>
        <Title level={2} style={{ marginTop: 0, marginBottom: 8 }}>
          Explore the library
        </Title>
        <Paragraph style={{ marginBottom: 0 }}>
          Find your next book, narrow the catalogue with filters, and jump straight into details.
        </Paragraph>
      </div>

      <Input.Search
        aria-label="Search books by title or author"
        placeholder="Search books by title or author"
        defaultValue={bookFilter.bookTitle ?? undefined}
        key={bookFilter.bookTitle ?? ''}
        onSearch={(bookTitle) =>
          dispatch(updateBookFilter({ ...bookFilter, bookTitle: bookTitle || undefined }))
        }
        allowClear
        enterButton="Search"
      />
      <BookFilter />
      {!isBookDefaultFilter(bookFilter) && (
        <Button onClick={() => dispatch(clearBookFilter())}>Clear filters</Button>
      )}

      {loading ? (
        <CustomSpin loading />
      ) : error ? (
        <Empty description="Could not load books.">
          <Button onClick={() => setAttempt(attempt + 1)}>Try again</Button>
        </Empty>
      ) : books?.length ? (
        <>
          <div className={styles.shelf}>
            {books?.map((b) => <BookOfList key={b.id} {...b} />)}
          </div>

          <BookPagination />
        </>
      ) : (
        <Empty
          description={
            isBookDefaultFilter(bookFilter) ? 'No books available' : 'No books match your filters'
          }
          image={React.createElement(FrownOutlined)}
        >
          {!isBookDefaultFilter(bookFilter) && (
            <Button onClick={() => dispatch(clearBookFilter())}>Clear filters</Button>
          )}
        </Empty>
      )}
    </Space>
  );
};

export default AllBooks;
