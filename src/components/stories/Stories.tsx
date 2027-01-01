import { useCallback, useRef, useContext, useEffect, useState, type ReactNode } from 'react';
import { Button, Modal, Spin } from 'antd';
import { ReadOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { ROUT_PAGE_NAME } from 'common/constants';
import { instanceAxios } from 'api/instanceAxios';
import { StoryCard, StoryCover, type StoryContent } from './Story';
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

export function FeedHeader({ children }: { children: ReactNode }) {
  const { stories } = useContext(StoriesContext);

  return (
    <>
      <div className={styles.heading}>
        {stories.length > 0 && <h2>Лента</h2>}
        {children}
      </div>
      <StoryShelf />
    </>
  );
}

export function StoryShelf({ archive, onExit }: { archive?: StorySummary[]; onExit?: () => void }) {
  const { stories, seen } = useContext(StoriesContext);
  const items = archive ?? stories;
  // Refreshed summaries replace the keys, releasing old slides and their images.
  const [cache] = useState(() => new WeakMap<StorySummary, PublishedStory>());
  const [selected, setSelected] = useState<StorySummary>();
  const position = selected ? items.findIndex((item) => item.id === selected.id) : -1;
  const following = position >= 0 ? items[position + 1] : undefined;
  const close = useCallback(() => setSelected(undefined), []);
  if (!items.length && !selected) return null;

  return (
    <>
      <section
        className={archive ? styles.archive : styles.shelf}
        aria-label="Истории Book Activity"
      >
        {items.map((item) => {
          const unread = !item.seen && !seen.has(item.id);

          return (
            <button
              key={item.id}
              type="button"
              className={styles.open}
              data-unread={unread}
              onClick={() => setSelected(item)}
              aria-label={unread ? 'Новая история — ' + item.title : item.title}
            >
              <StoryCover story={item} />
            </button>
          );
        })}
      </section>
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
            <StoryShelf archive={archive} onExit={close} />
          ) : (
            'Здесь появятся истории об обновлениях.'
          )}
        </Modal>
      )}
    </>
  );
}
