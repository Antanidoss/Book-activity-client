import { useCallback, useRef, useContext, useEffect, useState, type ReactNode } from 'react';
import { Button, Modal, Spin } from 'antd';
import { CloseOutlined, ReadOutlined } from '@ant-design/icons';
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

function Viewer({ id, close, finish }: { id: string; close: () => void; finish: () => void }) {
  const { guest, markSeen } = useContext(StoriesContext);
  const navigate = useNavigate();
  const [story, setStory] = useState<StoryContent>();
  const [index, setIndex] = useState(0);
  const url = '/api/stories/' + id;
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
    const controller = new AbortController();
    instanceAxios
      .get<StoryContent>(url, { signal: controller.signal, timeout: 30000 })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setStory(data);
        record(data.slides.length === 1 ? 'complete' : 'view');
      })
      .catch(() => {
        if (!controller.signal.aborted) close();
      });

    return () => controller.abort();
  }, [url, record, close]);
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
      {story ? (
        <StoryCard
          story={story}
          index={index}
          onNext={next}
          onBack={() => setIndex(index - 1)}
          onClose={close}
        />
      ) : (
        <div className={styles.loading}>
          <Spin />
          <Button aria-label="Закрыть историю" icon={<CloseOutlined />} onClick={close} />
        </div>
      )}
    </Modal>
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
  const [selected, setSelected] = useState<string>();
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
              onClick={() => setSelected(item.id)}
              aria-label={unread ? 'Новая история — ' + item.title : item.title}
            >
              <StoryCover story={item} />
            </button>
          );
        })}
      </section>
      {selected && <Viewer id={selected} close={close} finish={onExit ?? close} />}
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
