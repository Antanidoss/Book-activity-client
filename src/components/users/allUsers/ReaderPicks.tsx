import { useEffect, useState } from 'react';
import { ReloadOutlined } from '@ant-design/icons';
import { useQuery } from '@apollo/client';
import { Button } from 'antd';
import { translate } from 'app/language';
import { CustomSpin } from 'commonComponents';
import { GET_READER_PICKS, ReaderSection } from 'query';
import Directory from './Directory';
import { LoadError } from './Reader';
import { PickCard, Together } from './PickCard';
import { readHistory, rotatePicks, saveHistory } from './history';
import styles from './index.module.css';

const titles = {
  SIMILAR: translate('Similar readers'),
  TOGETHER: translate('Reading together'),
  DISCOVER: translate('Discover books through readers'),
  CIRCLE: translate('Friends of friends'),
};
const sizes = { SIMILAR: 12, TOGETHER: 3, DISCOVER: 3, CIRCLE: 3 };
const previews = { ...sizes, SIMILAR: 3 };

type Props = { viewer: string };

export default function ReaderPicks(props: Props) {
  const { data, loading, error, refetch } = useQuery<{ readerPicks: ReaderSection[] }>(
    GET_READER_PICKS,
    {
      fetchPolicy: 'network-only',
      notifyOnNetworkStatusChange: true,
    },
  );
  const reload = () => refetch();
  if (loading && !data) return <CustomSpin loading />;
  if (error || !data?.readerPicks) return <LoadError retry={() => void reload().catch(() => {})} />;
  const day = new Date().toISOString().slice(0, 10);

  return <Picks key={day} {...props} day={day} sections={data.readerPicks} reload={reload} />;
}

function Picks({
  viewer,
  day,
  sections,
  reload,
}: Props & {
  day: string;
  sections: ReaderSection[];
  reload: () => Promise<unknown>;
}) {
  const [history, setHistory] = useState(() => readHistory(viewer, day));
  const [followed, setFollowed] = useState<string[]>([]);
  const onFollow = (id: string) => setFollowed((previous) => [...previous, id]);
  const [limits, setLimits] = useState(previews);
  const [bookId, setBookId] = useState('');
  const dismiss = (id: string) =>
    setHistory((old) => ({ ...old, dismissed: [...old.dismissed, id] }));
  const refresh = () => {
    setHistory({ ...history, rotation: history.rotation + 1 });
    setLimits(previews);
    void reload()
      .then(() => setFollowed([]))
      .catch(() => {});
  };

  const groups = sections.flatMap(({ kind, items }) => {
    const pool = items.filter(
      ({ reader, books }) =>
        reader.id !== viewer &&
        !reader.isSubscribed &&
        !followed.includes(reader.id) &&
        !history.dismissed.includes(reader.id) &&
        (kind !== 'TOGETHER' || books.length),
    );
    if (!pool.length) return [];
    const together = kind === 'TOGETHER';
    const books = together
      ? [...new Map(pool.map(({ books }) => [books[0].book.id, books[0].book])).values()]
      : [];
    const selected = books.find((b) => b.id === bookId) ?? books[0];
    const ranked = together
      ? pool.filter((item) => item.books[0].book.id === selected.id)
      : rotatePicks(pool, history, sizes[kind]);

    return [
      {
        kind,
        books,
        selected,
        visible: ranked.slice(0, limits[kind]),
        more: ranked.length > limits[kind],
      },
    ];
  });

  useEffect(() => {
    const seen = new Set(history.seen);
    groups.forEach(({ visible }) => visible.forEach(({ reader }) => seen.add(reader.id)));
    if (seen.size > history.seen.length) setHistory({ ...history, seen: [...seen] });
  }, [groups, history]);

  useEffect(() => saveHistory(viewer, history), [history, viewer]);

  return (
    <div className={styles.sections}>
      {groups.map(({ kind, books, selected, visible, more }, index) => (
        <section key={kind} className={styles.section} aria-label={titles[kind]}>
          <div className={styles.header}>
            <h3>{titles[kind]}</h3>
            {index === 0 && (
              <Button icon={<ReloadOutlined />} onClick={refresh}>
                {translate('Refresh picks')}
              </Button>
            )}
          </div>
          {kind === 'TOGETHER' ? (
            <Together
              items={visible}
              books={books}
              selected={selected}
              onSelect={setBookId}
              onFollow={onFollow}
              onDismiss={dismiss}
            />
          ) : (
            <div className={styles.grid}>
              {visible.map((item) => (
                <PickCard
                  key={item.reader.id}
                  item={item}
                  kind={kind}
                  onFollow={onFollow}
                  onDismiss={dismiss}
                />
              ))}
            </div>
          )}
          {more && (
            <Button
              className={styles.more}
              onClick={() =>
                setLimits({
                  ...limits,
                  [kind]: limits[kind] < sizes[kind] ? sizes[kind] : limits[kind] + sizes[kind],
                })
              }
            >
              {translate('Show more')}
            </Button>
          )}
        </section>
      ))}
      {!groups.length && (
        <Directory viewer={viewer} fallback={{ dismissed: history.dismissed, dismiss }} />
      )}
    </div>
  );
}
