import { translate } from 'app/language';
import { Button, Empty, Segmented } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import BookOfList from './item';
import BookPagination from './pagination';
import BookListLayout from '../../common/BookListLayout';
import { FrownOutlined } from '@ant-design/icons';
import { useLazyQuery } from '@apollo/client';
import {
  GetBooks,
  GetBooksItem,
  GET_BOOKS,
  GET_BOOKS_BY_TAG,
  GET_BOOK_SUGGESTIONS,
  GET_TAGGED_BOOK_SUGGESTIONS,
} from 'query';
import BookFilter from './filter';
import BookSearch from 'commonComponents/BookSearch';
import LibraryTour from './LibraryTour';
import LibraryPicks from './LibraryPicks';
import {
  updateBookTotalCount,
  updateBookAnchor,
  updateBookFilter,
  clearBookFilter,
  bookSelectors,
  userSelectors,
  useAppDispatch,
  useAppSelector,
} from 'store';
import coverStyles from 'commonComponents/BookCover.module.css';
import { isBookDefaultFilter, ROUT_PAGE_NAME } from 'common';
import { useNavigate, useSearchParams } from 'react-router-dom';
import controls from 'commonComponents/BookFilters.module.css';
import styles from './index.module.css';

const AllBooks: React.FC<React.PropsWithChildren> = ({ children }) => {
  const bookFilter = useAppSelector(bookSelectors.filter);
  const viewer = useAppSelector(userSelectors.userId);
  const sort = useAppSelector(bookSelectors.sort);
  const anchorIndex = useAppSelector(bookSelectors.anchorIndex);
  const totalCount = useAppSelector(bookSelectors.totalCount);
  const [pageSize, setPageSize] = useState(0);
  const pageNumber = pageSize ? Math.floor(anchorIndex / pageSize) + 1 : 1;
  const paginationSkip = (pageNumber - 1) * pageSize;
  const remaining = totalCount - paginationSkip;
  const cardCount = paginationSkip > 0 && remaining > 0 ? Math.min(remaining, pageSize) : pageSize;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [books, setBooks] = useState<GetBooksItem[]>();
  const onAdded = React.useCallback((id: string) => {
    setBooks((current) =>
      current?.map((book) => (book.id === id ? { ...book, isActiveBook: true } : book)),
    );
  }, []);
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
  const tags = useMemo(
    () => [
      ...new Set(
        params
          .getAll('tag')
          .map((tag) => tag.trim())
          .filter(Boolean),
      ),
    ],
    [params],
  );
  const readable = params.get('view') === 'read';
  const showPicks =
    !readable && !hasFilters && !tags.length && sort === 'NEWEST' && params.get('view') !== 'all';

  const searchTags = (values: string[]) => {
    const next = new URLSearchParams(params);
    next.delete('tag');
    values.forEach((value) => next.append('tag', value));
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
  const getBooks = tags.length ? getTagged : getAll;

  const variables = useMemo(
    () => ({
      skip: paginationSkip,
      take: pageSize,
      search: bookFilter.bookTitle,
      ...(bookFilter.tags?.length && { tags: bookFilter.tags }),
      sort,
      ratingRange: { from: bookFilter.averageRatingFrom, to: bookFilter.averageRatingTo },
      filter: {
        ...(readable && { publicEditionId: { neq: null } }),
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
    [paginationSkip, pageSize, bookFilter, sort, readable],
  );

  useEffect(() => {
    if (
      tags.length !== (bookFilter.tags?.length ?? 0) ||
      tags.some((tag, i) => tag !== bookFilter.tags?.[i])
    ) {
      dispatch(updateBookFilter({ ...bookFilter, tags }));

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
    viewer,
    dispatch,
    variables,
    attempt,
    pageSize,
    paginationSkip,
    bookFilter,
    tags,
    showPicks,
  ]);

  return (
    <div className={styles.library}>
      <div data-tour="search" className={controls.toolbar + ' ' + styles.catalogToolbar}>
        <BookSearch
          label={translate('Search books by title, author, ISBN, or tag')}
          placeholder={translate('Title, author, ISBN or tag')}
          value={bookFilter.bookTitle}
          query={tags.length ? GET_TAGGED_BOOK_SUGGESTIONS : GET_BOOK_SUGGESTIONS}
          variables={(search) => ({ ...variables, skip: 0, search })}
          onSearch={(bookTitle) => dispatch(updateBookFilter({ ...bookFilter, bookTitle }))}
        />
        <BookFilter onReset={clearFilters} onTagSearch={searchTags} />
      </div>
      {children}
      <div className={styles.heading}>
        <Segmented
          className={styles.sections}
          aria-label="Раздел библиотеки"
          shape="round"
          size="large"
          options={[
            { value: 'picks', label: 'Подборки' },
            { value: 'all', label: 'Все книги' },
            { value: 'read', label: 'Читать сейчас' },
          ]}
          value={showPicks ? 'picks' : readable ? 'read' : 'all'}
          onChange={(view) => {
            if (view === 'picks') clearFilters();
            else {
              dispatch(updateBookAnchor(0));
              const next = new URLSearchParams(params);
              next.set('view', view);
              setParams(next);
            }
          }}
        />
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
      {!showPicks && !children && !loading && !error && (
        <LibraryTour canAdd={!!books?.some((book) => !book.isActiveBook)} />
      )}
      {hasFilters && (
        <div className={styles.filters}>
          {tags.map((tag) => (
            <Button
              key={tag}
              aria-label={`Убрать метку «${tag}»`}
              onClick={() => searchTags(tags.filter((item) => item !== tag))}
            >
              Метка «{tag}» ×
            </Button>
          ))}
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
        <BookListLayout
          list="catalog"
          onPageSizeChange={setPageSize}
          loadingCards={
            loading
              ? Array.from({ length: cardCount }, (_, index) => (
                  <div key={index} className={styles.skeleton} aria-hidden="true">
                    <div className={coverStyles.loading} />
                    <span />
                    <span />
                  </div>
                ))
              : null
          }
        >
          {error
            ? null
            : books?.map((item, index) => (
                <BookOfList key={item.id} book={item} onAdded={onAdded} eager={index < 3} />
              ))}
        </BookListLayout>
      )}
      {showPicks ? (
        <LibraryPicks showTour={!children} />
      ) : error ? (
        <Empty description={error}>
          <Button onClick={() => setAttempt(attempt + 1)}>{translate('Try again')}</Button>
        </Empty>
      ) : books?.length ? (
        <BookPagination current={pageNumber} pageSize={pageSize} />
      ) : loading ? null : (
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
