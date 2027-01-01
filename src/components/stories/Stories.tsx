import { useCallback, useRef, useContext, useEffect, useId, useState, type ReactNode } from 'react';
import { Button, Modal, Spin } from 'antd';
import { ArrowRightOutlined, DownOutlined, ReadOutlined, ReloadOutlined } from '@ant-design/icons';
import { formatNewStoryCount } from 'app/language';
import { useNavigate } from 'react-router-dom';
import { ROUT_PAGE_NAME } from 'common/constants';
import { instanceAxios } from 'api/instanceAxios';
import { StoryArt, StoryCard, StoryCover, storyThemes, type StoryContent } from './Story';
import { StoriesContext, type StorySummary } from './StoryProvider';
import styles from './Stories.module.css';

const targets = [
  '',
  ROUT_PAGE_NAME.USER_PROFILE + '#reader-dna',
  ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS,
  ROUT_PAGE_NAME.ALL_BOOKS,
  ROUT_PAGE_NAME.FEED,
];

type PublishedStory = StoryContent & { endsAt: string };

type ViewerProps = {
  item: StorySummary;
  cache: WeakMap<StorySummary, PublishedStory>;
  close: () => void;
  finish: () => void;
  onNextStory?: () => void;
};

function Viewer({ item, cache, close, finish, onNextStory }: ViewerProps) {
  const { id } = item;
  const { guest, markSeen } = useContext(StoriesContext);
  const navigate = useNavigate();
  const [story, setStory] = useState(() => {
    const cached = cache.get(item);

    return cached && (!guest || Date.parse(cached.endsAt) > Date.now()) ? cached : undefined;
  });
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  const url = '/api/stories/' + id;
  const opened = useRef(false);
  const completed = useRef(false);
  const record = useCallback(
    (event: 'view' | 'complete' | 'click') => {
      if (guest) {
        if (event === 'complete') markSeen(id);

        return;
      }

      if (event === 'complete' && completed.current) return;
      if (event === 'complete') completed.current = true;
      void instanceAxios
        .post(url + '/events', { event })
        .then(() => {
          if (event !== 'view') markSeen(id);
        })
        .catch(() => {
          if (event === 'complete') completed.current = false;
        });
    },
    [url, markSeen, id, guest],
  );
  useEffect(() => {
    if (failed || opened.current) return;
    if (story) {
      opened.current = true;
      record(story.slides.length === 1 ? 'complete' : 'view');

      return;
    }

    const controller = new AbortController();
    instanceAxios
      .get<PublishedStory>(url, { signal: controller.signal, timeout: 30000 })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (!data.slides?.length) return setFailed(true);
        cache.set(item, data);
        setStory(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });

    return () => controller.abort();
  }, [url, record, story, failed, item, cache]);
  const next = () => {
    if (!story) return;
    if (index < story.slides.length - 1) {
      if (index + 2 === story.slides.length) record('complete');
      setIndex(index + 1);

      return;
    }

    if (story.target) {
      record('click');
      finish();
      const target = targets[story.target];
      if (guest && (story.target === 1 || story.target === 2)) {
        navigate(ROUT_PAGE_NAME.USER_LOGIN, { state: { returnTo: target } });
      } else navigate(target);
    } else close();
  };

  return (
    <StoryCard
      story={story ?? { theme: item.theme }}
      index={index}
      onNext={next}
      onNextStory={onNextStory}
      onBack={() => setIndex(index - 1)}
      onClose={close}
      onRetry={failed ? () => setFailed(false) : undefined}
    />
  );
}

export function FeedHeader({ children }: { children?: ReactNode }) {
  const { stories, seen } = useContext(StoriesContext);
  // Keep the cover order and the next-story arrow stable for this visit.
  const [readAtEntry, setReadAtEntry] = useState<Set<string>>();
  if (stories.length && !readAtEntry) {
    setReadAtEntry(new Set(stories.filter((s) => s.seen || seen.has(s.id)).map((s) => s.id)));
  }

  if (!stories.length && readAtEntry) setReadAtEntry(undefined);
  const items = readAtEntry
    ? [...stories].sort((a, b) => Number(readAtEntry.has(a.id)) - Number(readAtEntry.has(b.id)))
    : stories;

  return (
    <>
      <StoryShelf items={items} />
      {(stories.length > 0 || children) && (
        <div className={styles.heading}>
          {stories.length > 0 && <h2>Лента</h2>}
          {children}
        </div>
      )}
    </>
  );
}

function Updates({ children }: { children: ReactNode }) {
  const { stories, seen } = useContext(StoriesContext);
  const id = useId();
  const unread = stories.filter((item) => !item.seen && !seen.has(item.id));
  const [collapsedFor, setCollapsedFor] = useState<Set<string> | null>(() =>
    unread.length ? null : new Set(),
  );
  if (collapsedFor && unread.some((item) => !collapsedFor.has(item.id))) setCollapsedFor(null);

  return (
    <section className={styles.updates} aria-label="Истории Book Activity">
      <h2>
        <button
          type="button"
          className={styles.toggle}
          aria-controls={id}
          aria-expanded={!collapsedFor}
          onClick={() =>
            setCollapsedFor(collapsedFor ? null : new Set(unread.map((item) => item.id)))
          }
        >
          <span aria-hidden className={styles.spark}>
            ✦
          </span>
          <span>
            Что нового<span className={styles.brand}> в Book Activity</span>
          </span>
          <span className={styles.badge}>
            {unread.length ? formatNewStoryCount(unread.length) : 'Просмотрено'}
          </span>
          <DownOutlined aria-hidden className={styles.chevron} />
        </button>
      </h2>
      <div id={id} hidden={!!collapsedFor}>
        <div className={styles.shelf}>{children}</div>
      </div>
    </section>
  );
}

function StoryShelf({ items, onExit }: { items: StorySummary[]; onExit?: () => void }) {
  const { seen } = useContext(StoriesContext);
  // Refreshed summaries replace the keys, releasing old slides and their images.
  const [cache] = useState(() => new WeakMap<StorySummary, PublishedStory>());
  const [selected, setSelected] = useState<StorySummary>();
  const position = selected ? items.findIndex((item) => item.id === selected.id) : -1;
  const following = position >= 0 ? items[position + 1] : undefined;
  const close = useCallback(() => setSelected(undefined), []);

  const covers = items.map((item) => {
    const unread = !item.seen && !seen.has(item.id);

    return (
      <button
        key={item.id}
        type="button"
        className={onExit ? styles.open : styles.tile}
        data-unread={unread}
        onClick={() => setSelected(item)}
        aria-label={unread ? 'Новая история — ' + item.title : item.title}
      >
        {onExit ? (
          <StoryCover story={item} />
        ) : (
          <span className={styles.face} style={{ backgroundColor: storyThemes[item.theme] }}>
            <StoryArt theme={item.theme} index={0} />
            <strong>{item.title}</strong>
            <span>
              {unread ? (
                <>
                  Смотреть <ArrowRightOutlined />
                </>
              ) : (
                <>
                  Ещё раз <ReloadOutlined />
                </>
              )}
            </span>
          </span>
        )}
      </button>
    );
  });

  return (
    <>
      {onExit ? (
        <section className={styles.archive} aria-label="Истории Book Activity">
          {covers}
        </section>
      ) : (
        items.length > 0 && <Updates>{covers}</Updates>
      )}
      {selected && (
        <Modal
          open
          centered
          title={null}
          aria-label="История Book Activity"
          width={370}
          footer={null}
          onCancel={close}
          closable={false}
          styles={{ content: { padding: 0, background: 'transparent', boxShadow: 'none' } }}
        >
          <Viewer
            key={selected.id}
            item={selected}
            cache={cache}
            close={close}
            finish={onExit ?? close}
            onNextStory={following ? () => setSelected(following) : undefined}
          />
        </Modal>
      )}
    </>
  );
}

export function StoryArchive() {
  const [open, setOpen] = useState(false);
  const [archive, setArchive] = useState<StorySummary[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setArchive(undefined);
    setFailed(false);
    instanceAxios
      .get<StorySummary[]>('/api/stories?archive=true', {
        signal: controller.signal,
        timeout: 15000,
      })
      .then(({ data }) => {
        if (!controller.signal.aborted) setArchive(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });

    return () => controller.abort();
  }, [open]);
  const close = () => setOpen(false);

  return (
    <>
      <Button type="text" block icon={<ReadOutlined />} onClick={() => setOpen(true)}>
        Что нового
      </Button>
      {open && (
        <Modal open onCancel={close} title="Что нового" footer={null} width={640}>
          {failed ? (
            'Не удалось загрузить истории.'
          ) : !archive ? (
            <Spin />
          ) : archive.length ? (
            <StoryShelf items={archive} onExit={close} />
          ) : (
            'Здесь появятся истории об обновлениях.'
          )}
        </Modal>
      )}
    </>
  );
}
