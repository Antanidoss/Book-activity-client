import { freshMs, refreshOnFocus } from 'components/common/refreshOnFocus';
import { translate } from 'app/language';
import { Button, Empty, Space, Typography } from 'antd';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FrownOutlined } from '@ant-design/icons';
import { GetActiveBooks, LibraryBook, GET_ACTIVE_BOOKS } from 'query';
import { useLazyQuery } from '@apollo/client';
import ActiveBookPagination from './pagination';
import ActiveBookFilter from './filter';
import ActiveBookForList from './item';
import WantedBooks, { PlannedBook } from './WantedBooks';
import BookListLayout from '../../common/BookListLayout';
import { CustomSpin } from 'commonComponents';
import {
  activeBookSelectors,
  updateActiveBookTotalCount,
  updateActiveBookPageNumber,
  useAppDispatch,
  useAppSelector,
} from 'store';
import { ROUT_PAGE_NAME } from 'common';
import { Link } from 'react-router-dom';
import { clearActiveBookFilter } from 'store';

import DiaryPanelView from 'components/diary/DiaryPanel';
import type { Diary } from 'components/diary/api';
import ShelfTabsView from 'components/shelves/ShelfTabs';

const { Title } = Typography;
const DiaryPanel = React.memo(DiaryPanelView);
const ShelfTabs = React.memo(ShelfTabsView);

const AllCurUserActiveBooks: React.FC = () => {
  const activeBookFilter = useAppSelector(activeBookSelectors.filter);
  const pageSize = useAppSelector(activeBookSelectors.pageSize);
  const paginationSkip = useAppSelector(activeBookSelectors.paginationSkip);

  const [diary, setDiary] = useState<Diary>();
  const [loading, setLoading] = useState<'reading' | 'books' | false>('reading');
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [diaryVersion, setDiaryVersion] = useState(0);
  const [shelfVersion, setShelfVersion] = useState(0);
  const nextBookRefresh = useRef(0);
  const [status, setStatus] = useState('All');
  const [activeBooks, setActiveBooks] = useState<LibraryBook[]>();
  const activeBookIds = useMemo(
    () => activeBooks?.flatMap(({ id }) => (typeof id === 'string' ? [id] : [])) ?? [],
    [activeBooks],
  );
  const entries = useMemo(
    () => new Map(diary?.entries.map((entry) => [entry.activeBookId, entry])),
    [diary],
  );

  const dispatch = useAppDispatch();

  const [getActiveBooks] = useLazyQuery<GetActiveBooks>(GET_ACTIVE_BOOKS, {
    fetchPolicy: 'network-only',
  });

  const personal = !['All', 'Reading', 'Finished', 'Want to read'].includes(status);

  useEffect(() => {
    if (status === 'Want to read') {
      nextBookRefresh.current = Date.now() + freshMs;

      return;
    }

    let active = true;
    nextBookRefresh.current = Infinity;
    setLoading((current) => current || 'books');
    setError(false);
    getActiveBooks({
      variables: {
        skip: paginationSkip,
        take: pageSize,
        withFullRead: status !== 'Reading',
        completed: status === 'Finished' ? true : undefined,
        shelfId: personal ? status : undefined,
        title: activeBookFilter.bookTitle,
        sort: activeBookFilter.sortBy,
      },
      // A file upload can finish while a focus refresh is still in flight.
      context: { queryDeduplication: attempt === 0 },
    })
      .then((res) => {
        if (!active) return;
        if (res.error) throw res.error;
        const totalCount = res.data?.activeBooks.totalCount ?? 0;
        dispatch(updateActiveBookTotalCount(totalCount));
        const lastPage = Math.max(1, Math.ceil(totalCount / pageSize));
        if (paginationSkip >= lastPage * pageSize) {
          dispatch(updateActiveBookPageNumber(lastPage));

          return;
        }

        nextBookRefresh.current = Date.now() + freshMs;
        setLoading(false);
        setActiveBooks(res.data?.activeBooks.items);
      })
      .catch(() => {
        if (!active) return;
        nextBookRefresh.current = 0;
        setError(true);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    activeBookFilter,
    personal,
    getActiveBooks,
    dispatch,
    attempt,
    pageSize,
    paginationSkip,
    status,
  ]);

  const refreshBooks = useCallback(() => setAttempt((value) => value + 1), []);
  const refreshReading = useCallback(() => {
    setLoading('reading');
    refreshBooks();
    setDiaryVersion((value) => value + 1);
  }, [refreshBooks]);
  const refreshShelves = useCallback(() => setShelfVersion((value) => value + 1), []);
  const changeShelf = useCallback(
    (value: string) => {
      if (value === status) return;
      setActiveBooks(undefined);
      setLoading('reading');
      setStatus(value);
      dispatch(updateActiveBookPageNumber(1));
    },
    [dispatch, status],
  );

  useEffect(() => {
    let nextPanelRefresh = Date.now() + freshMs;
    const onFocus = () => {
      const now = Date.now();
      refreshBooks();
      if (now < nextPanelRefresh) return;
      nextPanelRefresh = now + freshMs;
      setLoading('reading');
      setDiaryVersion((value) => value + 1);
      refreshShelves();
    };

    const onShelvesUpdated = () => {
      refreshShelves();
      refreshBooks();
    };

    const stop = refreshOnFocus(
      () =>
        nextBookRefresh.current === 0 ? 0 : Math.max(nextBookRefresh.current, nextPanelRefresh),
      onFocus,
    );
    window.addEventListener('reading-updated', refreshReading);
    window.addEventListener('shelves-updated', onShelvesUpdated);

    return () => {
      stop();
      window.removeEventListener('reading-updated', refreshReading);
      window.removeEventListener('shelves-updated', onShelvesUpdated);
    };
  }, [refreshBooks, refreshReading, refreshShelves]);

  return (
    <Space direction="vertical" size={24} style={{ width: '100%' }}>
      <div className="page-card">
        <Title level={2} style={{ margin: '0 0 16px', fontSize: 'clamp(22px, 6vw, 30px)' }}>
          {translate('My books')}
        </Title>
        <DiaryPanel
          version={diaryVersion}
          onLoad={setDiary}
          pending={loading === 'reading' && status !== 'Want to read'}
          activeBookIds={activeBookIds}
        />
      </div>

      <ShelfTabs
        version={shelfVersion}
        onRefresh={refreshShelves}
        value={status}
        onChange={changeShelf}
      />
      {status !== 'Want to read' && <ActiveBookFilter />}

      {status === 'Want to read' ? (
        <WantedBooks />
      ) : loading && !activeBooks?.length ? (
        <CustomSpin loading />
      ) : error ? (
        <Empty description={translate('Could not load your books.')}>
          <Button onClick={refreshBooks}>{translate('Try again')}</Button>
        </Empty>
      ) : activeBooks?.length ? (
        <>
          <BookListLayout list="active" pagination={<ActiveBookPagination />}>
            {activeBooks.map((a) =>
              a.id === null ? (
                <PlannedBook key={a.book.id} book={a.book} refresh={refreshReading} />
              ) : (
                <ActiveBookForList
                  key={a.id}
                  activeBook={a}
                  entry={entries.get(a.id)}
                  today={diary?.today}
                  refreshBooks={refreshBooks}
                  refreshReading={refreshReading}
                />
              ),
            )}
          </BookListLayout>
          {loading && <CustomSpin loading />}
        </>
      ) : (
        <Empty
          description={
            activeBookFilter.bookTitle
              ? translate('No books match your filters')
              : personal
                ? translate('This shelf is empty.')
                : status === 'Reading'
                  ? translate('You are not reading any books yet')
                  : status === 'Finished'
                    ? translate('You have no finished books yet')
                    : translate('You have no books yet')
          }
          image={React.createElement(FrownOutlined)}
          imageStyle={{ fontSize: '30px', display: 'inline' }}
        >
          {!activeBookFilter.bookTitle ? (
            <Link to={ROUT_PAGE_NAME.ALL_BOOKS}>{translate('Explore the library')}</Link>
          ) : (
            <Button onClick={() => dispatch(clearActiveBookFilter())}>
              {translate('Clear filters')}
            </Button>
          )}
        </Empty>
      )}
    </Space>
  );
};

export default AllCurUserActiveBooks;
