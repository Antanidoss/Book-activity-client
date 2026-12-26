import { translate } from 'app/language';
import { Button, Empty, Input, Segmented, Typography } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import BookOfList from './item';
import BookPagination from './pagination';
import BookListLayout from '../../common/BookListLayout';
import { FrownOutlined } from '@ant-design/icons';
import { useLazyQuery } from '@apollo/client';
import { GetBooks, GetBooksItem, GET_BOOKS, GET_BOOKS_BY_TAG } from 'query';
import BookFilter from './filter';
import LibraryTour from './LibraryTour';
import LibraryPicks from './LibraryPicks';
import {
  updateBookTotalCount,
  updateBookAnchor,
  updateBookFilter,
  clearBookFilter,
  bookSelectors,
  useAppDispatch,
  useAppSelector,
} from 'store';
import { CustomSpin } from 'commonComponents';
import { isBookDefaultFilter, ROUT_PAGE_NAME } from 'common';
import { useNavigate, useSearchParams } from 'react-router-dom';
import controls from 'commonComponents/BookFilters.module.css';
import styles from './index.module.css';

const { Title } = Typography;

const AllBooks: React.FC<React.PropsWithChildren> = ({ children }) => {
  const bookFilter = useAppSelector(bookSelectors.filter);
  const sort = useAppSelector(bookSelectors.sort);
  const anchorIndex = useAppSelector(bookSelectors.anchorIndex);
  const [pageSize, setPageSize] = useState(0);
  const pageNumber = pageSize ? Math.floor(anchorIndex / pageSize) + 1 : 1;
  const paginationSkip = (pageNumber - 1) * pageSize;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [books, setBooks] = useState<GetBooksItem[]>();
  const hasFilters = !isBookDefaultFilter(bookFilter);

  const requestButton = React.useRef<HTMLButtonElement>(null);
  const wasOpen = React.useRef(false);
  useEffect(() => {
    if (wasOpen.current && !children) requestButton.current?.focus();
    wasOpen.current = Boolean(children);
  }, [children]);

  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [params, setParams] = useSearchParams();
  const tag = params.get('tag')?.trim() || undefined;
  const showPicks = !hasFilters && !tag && sort === 'NEWEST' && params.get('view') !== 'all';

  const searchTag = (value?: string) => {
    const next = new URLSearchParams(params);
    const tag = value?.trim();
    if (tag) next.set('tag', tag);
    else next.delete('tag');
    dispatch(updateBookAnchor(0));
    setParams(next);
  };

  const clearFilters = () => {
    const next = new URLSearchParams(params);
    next.delete('tag');
    next.delete('view');
    setParams(next);
    dispatch(clearBookFilter());
  };

  const [getAll] = useLazyQuery<GetBooks>(GET_BOOKS, {
    fetchPolicy: 'network-only',
  });
  const [getTagged] = useLazyQuery<GetBooks>(GET_BOOKS_BY_TAG, {
    fetchPolicy: 'network-only',
  });
  const getBooks = tag ? getTagged : getAll;

  const variables = useMemo(
    () => ({
      skip: paginationSkip,
      take: pageSize,
      search: bookFilter.bookTitle,
      ...(bookFilter.tag && { tag: bookFilter.tag }),
      sort,
      ratingRange: { from: bookFilter.averageRatingFrom, to: bookFilter.averageRatingTo },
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
    if (bookFilter.tag !== tag) {
      dispatch(updateBookFilter({ ...bookFilter, tag }));

      return;
    }

    if (showPicks) {
      setPageSize(0);
      setBooks(undefined);
      setLoading(true);
      setError(undefined);

      return;
    }

    if (!pageSize) return;

    let active = true;
    setLoading(true);
    setError(undefined);
    getBooks({ variables })
      .then((res) => {
        if (!active) return;
        if (res.error) throw res.error;
        const totalCount = res.data?.books.totalCount ?? 0;
        dispatch(updateBookTotalCount(totalCount));
        const lastPage = Math.max(1, Math.ceil(totalCount / pageSize));
        if (paginationSkip >= lastPage * pageSize) {
          dispatch(updateBookAnchor((lastPage - 1) * pageSize));

          return;
        }

        setBooks(res.data?.books.items);
        setLoading(false);
      })
      .catch((reason) => {
        if (!active) return;
        const invalidRange = reason?.graphQLErrors?.[0]?.extensions?.errorCode === 4030;
        setError(
          invalidRange
            ? translate('Choose a rating range from 0 to 5.')
            : translate('Could not load books.'),
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    getBooks,
    dispatch,
    variables,
    attempt,
    pageSize,
    paginationSkip,
    bookFilter,
    tag,
    showPicks,
  ]);

  return (
    <div className={styles.library}>
      <div className={styles.heading}>
        <Title level={2} style={{ margin: 0 }}>
          Библиотека
        </Title>
        <Button
          ref={requestButton}
          aria-haspopup="dialog"
          onClick={() =>
            navigate(
              { pathname: ROUT_PAGE_NAME.REQUEST_BOOK, search: params.toString() },
              {
                state: { fromLibrary: true },
              },
            )
          }
        >
          Нет моей книги
        </Button>
      </div>

      <div data-tour="search" className={controls.toolbar + ' ' + styles.catalogToolbar}>
        <Input.Search
          size="large"
          aria-label={translate('Search books by title, author, ISBN, or tag')}
          placeholder={translate('Title, author, ISBN or tag')}
          defaultValue={bookFilter.bookTitle ?? undefined}
          key={bookFilter.bookTitle ?? ''}
          onSearch={(bookTitle) =>
            dispatch(updateBookFilter({ ...bookFilter, bookTitle: bookTitle.trim() || undefined }))
          }
          allowClear
          enterButton={translate('Search')}
        />
        <BookFilter onReset={clearFilters} tag={tag} onTagSearch={searchTag} />
      </div>
      {children}
      <Segmented
        aria-label="Раздел библиотеки"
        shape="round"
        size="large"
        options={[
          { value: 'picks', label: 'Подборки' },
          { value: 'all', label: 'Все книги' },
        ]}
        value={showPicks ? 'picks' : 'all'}
        onChange={(view) => {
          if (view === 'picks') clearFilters();
          else {
            dispatch(updateBookAnchor(0));
            setParams({ ...Object.fromEntries(params), view });
          }
        }}
      />
      {!showPicks && !children && !loading && !error && (
        <LibraryTour canAdd={!!books?.some((book) => !book.isActiveBook)} />
      )}
      {hasFilters && (
        <div className={styles.filters}>
          {tag && (
            <Button aria-label={`Убрать метку «${tag}»`} onClick={() => searchTag()}>
              Метка «{tag}» ×
            </Button>
          )}
          {bookFilter.author && (
            <Button
              onClick={() => dispatch(updateBookFilter({ ...bookFilter, author: undefined }))}
            >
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
                    categories: bookFilter.categories.filter(
                      (item) => item.value !== category.value,
                    ),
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
              {translate('Rating')}: {bookFilter.averageRatingFrom.toLocaleString('ru')}–
              {bookFilter.averageRatingTo.toLocaleString('ru')} ×
            </Button>
          )}
          <Button type="link" onClick={clearFilters}>
            {translate('Clear filters')}
          </Button>
        </div>
      )}

      {!showPicks && (
        <BookListLayout list="catalog" onPageSizeChange={setPageSize}>
          {error
            ? null
            : books?.map((item) => (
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
      )}
      {showPicks ? (
        <LibraryPicks showTour={!children} />
      ) : loading && !books?.length ? (
        <CustomSpin loading />
      ) : error ? (
        <Empty description={error}>
          <Button onClick={() => setAttempt(attempt + 1)}>{translate('Try again')}</Button>
        </Empty>
      ) : books?.length ? (
        <>
          <BookPagination current={pageNumber} pageSize={pageSize} />
          {loading && <CustomSpin loading />}
        </>
      ) : (
        <Empty
          description={
            hasFilters ? translate('No books match your filters') : translate('No books available')
          }
          image={React.createElement(FrownOutlined)}
        />
      )}
    </div>
  );
};

export default AllBooks;
