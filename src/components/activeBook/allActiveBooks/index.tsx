import { translate } from 'app/language';
import { Button, Empty, Segmented, Space, Typography } from 'antd';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FrownOutlined } from '@ant-design/icons';
import { GetActiveBooks, GetActiveBooksItem, GET_ACTIVE_BOOKS, Order } from 'query';
import { useLazyQuery } from '@apollo/client';
import ActiveBookPagination from './pagination';
import ActiveBookFilter from './filter';
import ActiveBookForList from './item';
import WantedBooks from './WantedBooks';
import BookListLayout from '../../common/BookListLayout';
import { CustomSpin } from 'commonComponents';
import {
  activeBookSelectors,
  updateActiveBookTotalCount,
  updateActiveBookPageNumber,
  useAppDispatch,
  useAppSelector,
} from 'store';
import { ROUT_PAGE_NAME, SortBy } from 'common';
import { Link } from 'react-router-dom';
import { clearActiveBookFilter } from 'store';

import DiaryPanel from 'components/diary/DiaryPanel';
import type { Diary } from 'components/diary/api';
import { ShelfButton } from 'components/shelves';

const { Title } = Typography;

const AllCurUserActiveBooks: React.FC = () => {
  const activeBookFilter = useAppSelector(activeBookSelectors.filter);
  const pageSize = useAppSelector(activeBookSelectors.pageSize);
  const paginationSkip = useAppSelector(activeBookSelectors.paginationSkip);

  const [diary, setDiary] = useState<Diary>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'All' | 'Reading' | 'Finished' | 'Want to read'>('All');
  const [activeBooks, setActiveBooks] = useState<GetActiveBooksItem[]>();

  const dispatch = useAppDispatch();

  const [getActiveBooks] = useLazyQuery<GetActiveBooks>(GET_ACTIVE_BOOKS, {
    fetchPolicy: 'network-only',
  });

  const variables = useMemo(() => {
    const order = {
      [SortBy.CreateDate]: { timeOfCreation: Order.ASC },
      [SortBy.CreateDateDescending]: { timeOfCreation: Order.DESC },
      [SortBy.UpdateDateDescending]: { timeOfUpdate: Order.DESC },
    }[activeBookFilter.sortBy];

    return {
      skip: paginationSkip,
      take: pageSize,
      withFullRead: status !== 'Reading',
      completed: status === 'Finished' ? true : undefined,
      order,
      filter:
        activeBookFilter.bookTitle === undefined
          ? undefined
          : {
              and: [
                {
                  book: { title: { contains: activeBookFilter.bookTitle } },
                },
              ],
            },
    };
  }, [activeBookFilter, pageSize, paginationSkip, status]);

  useEffect(() => {
    if (status === 'Want to read') return;
    let active = true;
    setLoading(true);
    setError(false);
    getActiveBooks({ variables })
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

        setLoading(false);
        setActiveBooks(res.data?.activeBooks.items);
      })
      .catch(() => {
        if (!active) return;
        setError(true);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [variables, getActiveBooks, dispatch, attempt, pageSize, paginationSkip, status]);

  useEffect(() => {
    const refresh = () => setAttempt((value) => value + 1);
    window.addEventListener('focus', refresh);

    window.addEventListener('reading-updated', refresh);

    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('reading-updated', refresh);
    };
  }, []);

  const refreshBooks = useCallback(() => setAttempt((value) => value + 1), []);

  return (
    <Space direction="vertical" size={24} style={{ width: '100%' }}>
      <div className="page-card" style={{ padding: 'clamp(12px, 6vw - 8px, 28px)' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            marginBottom: 16,
          }}
        >
          <Title level={2} style={{ margin: 0, fontSize: 'clamp(22px, 6vw, 30px)' }}>
            {translate('My books')}
          </Title>
          <ShelfButton />
        </div>
        <DiaryPanel version={attempt} onLoad={setDiary} />
      </div>

      <Segmented
        aria-label={translate('Reading status')}
        options={(['All', 'Reading', 'Finished', 'Want to read'] as const).map((value) => ({
          value,
          label: translate(value),
        }))}
        value={status}
        onChange={(value) => {
          setStatus(value as 'All' | 'Reading' | 'Finished' | 'Want to read');
          dispatch(updateActiveBookPageNumber(1));
        }}
      />
      {status !== 'Want to read' && <ActiveBookFilter />}

      {status === 'Want to read' ? (
        <WantedBooks />
      ) : loading && !activeBooks?.length ? (
        <CustomSpin loading={loading} />
      ) : error ? (
        <Empty description={translate('Could not load your books.')}>
          <Button onClick={() => setAttempt(attempt + 1)}>{translate('Try again')}</Button>
        </Empty>
      ) : activeBooks?.length ? (
        <>
          <BookListLayout list="active">
            {activeBooks.map((a) => (
              <ActiveBookForList
                key={a.id}
                activeBook={a}
                entry={diary?.entries.find((entry) => entry.activeBookId === a.id)}
                today={diary?.today}
                refreshBooks={refreshBooks}
                refreshVersion={attempt}
              />
            ))}
          </BookListLayout>
          <ActiveBookPagination />
          {loading && <CustomSpin loading />}
        </>
      ) : (
        <Empty
          description={
            activeBookFilter.bookTitle
              ? translate('No books match your filters')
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
