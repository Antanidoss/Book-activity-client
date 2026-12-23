import { useEffect, useState } from 'react';
import { useLazyQuery } from '@apollo/client';
import { Empty, Pagination, Select } from 'antd';
import { formatBookCount, formatFollowCount, formatReaderCount, translate } from 'app/language';
import { CustomSpin } from 'commonComponents';
import { GET_USERS, GetUsers, ReaderSort } from 'query';
import { Dismiss, Follow, LoadError, Profile } from './Reader';
import styles from './index.module.css';

const sorts = [
  { value: 'POPULAR', label: translate('Most readers') },
  { value: 'TRENDING', label: translate('Trending readers') },
  { value: 'COMPLETED', label: translate('Most completed books') },
  { value: 'REVIEWS', label: translate('Most reviews') },
  { value: 'NEWEST', label: translate('Recently registered') },
];
const pageSize = 20;

type DirectoryProps = {
  viewer?: string;
  search?: string;
  fallback?: { dismissed: string[]; dismiss: (id: string) => void };
};

export default function Directory(props: DirectoryProps) {
  const [sort, setSort] = useState<ReaderSort>('POPULAR');

  return (
    <section className={styles.section}>
      <div className={styles.header}>
        <h3>
          {translate(
            props.fallback ? 'Popular readers' : props.search ? 'Search results' : 'All readers',
          )}
        </h3>
        {!props.fallback && (
          <Select
            className={styles.sort}
            aria-label={translate('Sort by')}
            options={sorts}
            value={sort}
            onChange={setSort}
          />
        )}
      </div>
      <ReaderList key={sort + (props.search ?? '')} {...props} sort={sort} />
    </section>
  );
}

function ReaderList({
  viewer,
  search = '',
  sort,
  fallback,
}: DirectoryProps & { sort: ReaderSort }) {
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<GetUsers['users']>();
  const [error, setError] = useState(false);
  const [getUsers] = useLazyQuery<GetUsers>(GET_USERS, { fetchPolicy: 'network-only' });

  const dismissed = fallback?.dismissed;
  const onFollow = (id: string, followed: boolean) => {
    if (fallback) {
      setAttempt((n) => n + 1);

      return;
    }

    setResult(
      (current) =>
        current && {
          ...current,
          items: current.items.map((reader) =>
            reader.id === id
              ? {
                  ...reader,
                  isSubscribed: followed,
                  subscribersCount: reader.subscribersCount + (followed ? 1 : -1),
                }
              : reader,
          ),
        },
    );
  };

  useEffect(() => {
    let active = true;
    setResult(undefined);
    setError(false);
    getUsers({
      variables: {
        skip: (page - 1) * pageSize,
        take: pageSize,
        search,
        sort,
        onlyUnfollowed: dismissed ? true : undefined,
        filter: dismissed?.length
          ? { id: { nin: dismissed } }
          : viewer
            ? { id: { neq: viewer } }
            : undefined,
      },
    })
      .then(({ data, error }) => {
        if (!active) return;
        if (error || !data?.users) throw new Error();
        const lastPage = Math.max(1, Math.ceil(data.users.totalCount / pageSize));
        if (page > lastPage) setPage(lastPage);
        else setResult(data.users);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
    };
  }, [getUsers, attempt, page, viewer, search, sort, dismissed]);

  if (error) return <LoadError retry={() => setAttempt((n) => n + 1)} />;
  if (!result) return <CustomSpin loading />;

  const readers = result.items.filter(
    (reader) =>
      reader.id !== viewer &&
      (!fallback || (!reader.isSubscribed && !fallback.dismissed.includes(reader.id))),
  );

  return (
    <>
      {readers.length ? (
        <div className={styles.panel}>
          {readers.map((reader) => (
            <article className={styles.line} key={reader.id}>
              <Profile reader={reader} />
              <div className={styles.stats}>
                <span>{formatFollowCount(reader.subscribersCount, 'followers')}</span>
                <span>
                  {translate('Read:')} {formatBookCount(reader.completedBookCount)}
                </span>
                <span>{formatReaderCount(reader.bookOpinionCount, 'reviews')}</span>
              </div>
              <Follow reader={reader} onFollow={onFollow} />
              {fallback && <Dismiss reader={reader} onDismiss={fallback.dismiss} />}
            </article>
          ))}
        </div>
      ) : (
        <Empty description={translate('No readers found')} />
      )}
      <Pagination
        hideOnSinglePage
        current={page}
        pageSize={pageSize}
        total={result.totalCount}
        onChange={setPage}
        showSizeChanger={false}
      />
    </>
  );
}
