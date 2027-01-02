import { TelegramShare } from '../common/TelegramShare';
import { postAssetVersion } from './postAssetVersion';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Avatar, Button, Card, Dropdown, Modal, Space, Tag, Typography } from 'antd';
import {
  DeleteOutlined,
  DownOutlined,
  EditOutlined,
  EllipsisOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { instanceAxios, SERVER_ADDRESS } from 'api/instanceAxios';
import { userSelectors, useAppSelector } from 'store';
import { quoteStyle } from 'components/common/quoteStyle';
import { FeedSlot, observeView } from './FeedSlot';
import { FeedActions } from './FeedActions';
import { feedAvatarSrc, type FeedAvatar } from './feedAvatar';
import BookMention from 'components/common/BookMention';
import YandexAd from 'components/common/YandexAd';

import Composer, { type MentionedBook } from './Composer';
import ReadingMemory from './ReadingMemory';
import { FeedHeader } from 'components/stories/Stories';
import PostText from './PostText';
import './posts.css';

type Item = FeedAvatar & {
  version?: string;
  type: string;
  id: string;
  userId: string;
  userName: string;
  likesCount?: number;
  hasLike?: boolean;
  commentCount?: number;
  viewCount?: number;
  content: string;
  title?: string;
  preview?: string;
  hasCover?: boolean;
  imageCount?: number;
  createdAt: string;
  bookId?: string;
  bookTitle?: string;
  books?: MentionedBook[];
  following: boolean;
  grade?: number;
};
type Key = { type: string; id: string };
const eagerCards = 2;

const feedItemId = (item: Item) => `feed-item-${item.type}-${item.id}`;

function feedItemsWithAds(
  items: Item[],
  renderItem: (item: Item) => React.ReactNode,
  restoreId?: string,
) {
  const restoreIndex = restoreId ? items.findIndex((item) => feedItemId(item) === restoreId) : -1;
  let postCount = 0;

  return items.map((item, index) => {
    if (item.type === 'post') postCount++;
    const showAd = item.type === 'post' && postCount % 3 === 0;

    return (
      <React.Fragment key={`${item.type}:${item.id}`}>
        <FeedSlot
          id={feedItemId(item)}
          eager={index < eagerCards}
          restoring={restoreIndex >= 0 && Math.abs(restoreIndex - index) <= eagerCards}
        >
          {renderItem(item)}
        </FeedSlot>
        {showAd && (
          <div className="feed-ad">
            <YandexAd blockId="R-A-20647493-4" placement={item.id} />
          </div>
        )}
      </React.Fragment>
    );
  });
}

function PostInFeed({ item }: { item: Item }) {
  const body = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);
  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    const measure = () => {
      const lineHeight = parseFloat(getComputedStyle(element).lineHeight);
      setOverflow(element.getBoundingClientRect().height > 6 * lineHeight + 1);
    };

    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);

    return () => observer?.disconnect();
  }, [item.content]);

  const showExcerpt = overflow && !!item.preview;

  return (
    <div className="post-feed-copy">
      {item.hasCover && (
        <img
          className="post-cover"
          loading="lazy"
          src={`${SERVER_ADDRESS ?? ''}/api/feed/posts/${item.id}/cover${postAssetVersion(item.version)}`}
          alt=""
        />
      )}
      <div
        className={showExcerpt ? 'post-measure-only' : overflow ? 'post-excerpt' : undefined}
        aria-hidden={showExcerpt || undefined}
      >
        <div ref={body} className="post-measured-body">
          <PostText content={item.content} />
        </div>
      </div>
      {showExcerpt && <p className="post-excerpt">{item.preview}</p>}
      {overflow && <Link to={`/post/${item.id}`}>{'Читать далее'}</Link>}
    </div>
  );
}

const pluralRules = new Intl.PluralRules('ru');

export const FeedCard = React.memo(function FeedCard({
  item,
  onSeen,
  currentUserId,
  onDeleted,
  onEdited,
  onOpenPost,
  fullPost = false,
  startEditing = false,
}: {
  item: Item;
  fullPost?: boolean;
  startEditing?: boolean;
  onSeen?: (key: Key) => void;
  currentUserId?: string;
  onDeleted?: (id: string) => void;
  onEdited?: () => void;
  onOpenPost?: (href: string, postId: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const actionsButton = useRef<HTMLButtonElement>(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [editing, setEditing] = useState(startEditing);
  const ownPost = item.type === 'post' && !!currentUserId && item.userId === currentUserId;
  useEffect(() => {
    const element = ref.current;
    if (!element || !onSeen) return;

    return observeView(element, () => onSeen({ type: item.type, id: item.id }));
  }, [item.id, item.type, onSeen]);
  const books =
    item.type === 'post'
      ? (item.books ?? [])
      : item.books?.length
        ? item.books
        : item.bookId && item.bookTitle
          ? [{ id: item.bookId, title: item.bookTitle }]
          : [];
  const hiddenBooks = item.type === 'post' && !fullPost ? Math.max(0, books.length - 4) : 0;
  const plural = pluralRules.select(hiddenBooks);
  const bookWord = plural === 'one' ? 'книга' : plural === 'few' ? 'книги' : 'книг';

  return (
    <div
      ref={ref}
      data-post-id={onOpenPost ? item.id : undefined}
      onClickCapture={(event) => {
        if (!onOpenPost) return;
        const link = (event.target as Element).closest('a');
        if (link) onOpenPost(link.href, item.id);
      }}
    >
      <Card>
        <div className="feed-card-header">
          <Space align="center">
            <Link to={`/profile?userId=${item.userId}`} aria-label={item.userName}>
              <Avatar src={feedAvatarSrc(item)} icon={<UserOutlined />} />
            </Link>
            <Link to={`/profile?userId=${item.userId}`}>{item.userName}</Link>
          </Space>
          {ownPost && (
            <Dropdown
              autoFocus
              onOpenChange={setActionsOpen}
              placement="bottomRight"
              trigger={['click']}
              menu={{
                items: [
                  {
                    key: 'edit',
                    icon: <EditOutlined />,
                    label: 'Редактировать',
                    onClick: () => {
                      if (fullPost && onEdited) setEditing(true);
                      else {
                        const path = '/post/' + item.id;
                        onOpenPost?.(new URL(path, window.location.origin).href, item.id);
                        navigate(path, { state: { editPost: true } });
                      }
                    },
                  },
                  {
                    key: 'delete',
                    icon: <DeleteOutlined />,
                    label: 'Удалить',
                    danger: true,
                    onClick: () =>
                      Modal.confirm({
                        title: 'Удалить пост?',
                        okText: 'Удалить',
                        cancelText: 'Отмена',
                        okButtonProps: { danger: true },
                        onOk: async () => {
                          try {
                            await instanceAxios.delete(`/api/feed/posts/${item.id}`);
                            onDeleted?.(item.id);
                          } catch {
                            /* API reports the error. */
                          }
                        },
                      }),
                  },
                ],
              }}
            >
              <Button
                ref={actionsButton}
                aria-label="Действия с постом"
                aria-haspopup="menu"
                aria-expanded={actionsOpen}
                icon={<EllipsisOutlined />}
              />
            </Dropdown>
          )}
        </div>
        <Typography.Text
          type="secondary"
          className={item.type === 'review' ? 'review-meta' : undefined}
        >
          <time dateTime={item.createdAt} title={new Date(item.createdAt).toLocaleString()}>
            {new Date(item.createdAt).toLocaleString('ru-RU', {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </time>{' '}
          ·{' '}
          {item.type === 'post' ? (
            <Link to={`/post/${item.id}`}>{'Пост'}</Link>
          ) : item.type === 'quote' ? (
            'Цитата'
          ) : (
            'Отзыв'
          )}
          {!item.following && onSeen ? ' · Рекомендация' : ''}
          {item.type === 'post' && <TelegramShare kind="post" id={item.id} />}
        </Typography.Text>
        {item.type === 'post' ? (
          item.title ? (
            <article className="post-article">
              <h2>{fullPost ? item.title : <Link to={`/post/${item.id}`}>{item.title}</Link>}</h2>
              {fullPost ? (
                <PostText content={item.content} postId={item.id} version={item.version} />
              ) : (
                <PostInFeed item={item} />
              )}
            </article>
          ) : fullPost ? (
            <PostText content={item.content} postId={item.id} version={item.version} />
          ) : (
            <PostInFeed item={item} />
          )
        ) : item.content ? (
          <p
            className={item.type === 'review' ? 'feed-review' : undefined}
            style={item.type === 'quote' ? quoteStyle : undefined}
          >
            {item.content}
          </p>
        ) : null}
        {books.length > 0 && (
          <Space direction="vertical" style={{ width: '100%' }}>
            {books.slice(0, hiddenBooks ? 4 : undefined).map((book) => (
              <BookMention key={book.id} book={book}>
                {item.type === 'review' && item.bookId === book.id && item.grade != null && (
                  <span>
                    {'Оценка'}: {item.grade}/5
                  </span>
                )}
              </BookMention>
            ))}
            {hiddenBooks > 0 && (
              <Link to={`/post/${item.id}`}>
                <Tag>
                  + {hiddenBooks} {bookWord}
                </Tag>
              </Link>
            )}
          </Space>
        )}
        {item.type === 'review' && !item.bookId && item.grade != null && (
          <p>
            {'Оценка'}: {item.grade}/5
          </p>
        )}
        <FeedActions item={item} userId={currentUserId} />
        {ownPost && editing && fullPost && onEdited && (
          <Composer
            post={item}
            onClose={() => {
              setEditing(false);
              if (startEditing) {
                navigate(location, {
                  replace: true,
                  state: { ...location.state, editPost: false },
                });
              }

              actionsButton.current?.focus();
            }}
            onCreated={onEdited}
          />
        )}
      </Card>
    </div>
  );
});

export function PostPage() {
  const { id } = useParams();
  const location = useLocation();
  const [revision, setRevision] = useState(0);
  const [item, setItem] = useState<Item>();
  const [error, setError] = useState(false);
  const current = useAppSelector(userSelectors.curUser);
  useEffect(() => {
    let active = true;
    setError(false);
    void instanceAxios
      .get<Item>(`/api/feed/post/${id}`, {
        params: { avatarUrls: true },
        validateStatus: (status) => status === 200 || status === 404,
      })
      .then((r) => {
        if (!active) return;
        if (r.status === 404) setError(true);
        else setItem(r.data);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
    };
  }, [id, revision]);
  if (error)
    return (
      <Card>
        <Typography.Paragraph>Пост недоступен</Typography.Paragraph>
        <Link to="/feed">Перейти в ленту</Link>
      </Card>
    );
  if (!item || item.id.toLowerCase() !== id?.toLowerCase()) return <Card>{'Загрузка…'}</Card>;

  return (
    <FeedCard
      item={item}
      fullPost
      startEditing={location.state?.editPost === true}
      onEdited={() => setRevision((value) => value + 1)}
      currentUserId={current?.id}
      onDeleted={() => {
        setItem(undefined);
        setError(true);
      }}
    />
  );
}

const profilePageSize = 4;

export function ProfilePosts({ userId, preview = false }: { userId: string; preview?: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [restore, setRestore] = useState<
    { shown: number; href: string; postId?: string } | undefined
  >(() => {
    const saved = history.state?.profilePosts;

    return !preview && saved?.userId === userId ? saved : undefined;
  });
  const [visible, setVisible] = useState(profilePageSize);
  const [nextCursor, setNextCursor] = useState<Item>();
  const deletedPosts = useRef(new Set<string>());
  const [firstPageFailed, setFirstPageFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const current = useAppSelector(userSelectors.curUser);
  const requestVersion = useRef(0);
  const load = useCallback(
    (cursor?: Item, shown = 0, buffered = 0, target = shown + profilePageSize) => {
      const version = ++requestVersion.current;
      const take = preview ? 1 : Math.min(20, target - shown - buffered + 1);
      setLoading(true);
      void instanceAxios
        .get<Item[]>(`/api/feed/posts/${userId}`, {
          params: { take, avatarUrls: true, before: cursor?.createdAt, afterId: cursor?.id },
        })
        .then(({ data }) => {
          if (version !== requestVersion.current) return;
          setFirstPageFailed(false);
          const page = data.filter((post) => !deletedPosts.current.has(post.id));
          setItems((previous) => {
            const posts = new Map((cursor ? previous : []).map((post) => [post.id, post]));
            for (const post of page) posts.set(post.id, post);

            return [...posts.values()];
          });
          setVisible(target);
          // Older servers ignore take and return up to 20 posts.
          setNextCursor(
            data.length === take || data.length === 20 ? data[data.length - 1] : undefined,
          );
        })
        .catch(() => {
          if (version === requestVersion.current && !cursor) setFirstPageFailed(true);
        })
        .finally(() => {
          if (version === requestVersion.current) setLoading(false);
        });
    },
    [userId, preview],
  );
  const initialCount = useRef(restore?.shown);
  useEffect(() => {
    load(undefined, 0, 0, initialCount.current);
  }, [load]);

  const shown = Math.min(visible, items.length);
  // Measure the neighboring excerpts before centering a restored link.
  const restoreIndex = restore ? items.findIndex((post) => post.id === restore.postId) : -1;
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const buffered = items.length - shown;
  const lastCursor = useRef<string>();
  useEffect(() => {
    if (!restore || loading || !items.length) return;
    // A newer post may have shifted the saved link into the look-ahead row.
    if (restoreIndex >= shown) {
      setVisible(restoreIndex + 1);

      return;
    }

    const target =
      restore.postId && restoreIndex < 0 && !buffered && shown === restore.shown
        ? restore.shown + 1
        : restore.shown;
    if (shown < target && nextCursor && lastCursor.current !== nextCursor.id) {
      lastCursor.current = nextCursor.id;
      load(nextCursor, shown, buffered, target);

      return;
    }

    // Wait for long posts to collapse into excerpts before measuring their position.
    const frame = requestAnimationFrame(() => {
      const links = document.querySelectorAll<HTMLAnchorElement>('#profile-posts a');
      const link = Array.from(links).find(
        (element) =>
          element.href === restore.href &&
          (!restore.postId ||
            element.closest('[data-post-id]')?.getAttribute('data-post-id') === restore.postId),
      );
      link?.scrollIntoView({ block: 'center' });
      setRestore(undefined);
    });

    return () => cancelAnimationFrame(frame);
  }, [restore, restoreIndex, loading, items.length, shown, buffered, nextCursor, load]);

  const rememberPosition = useCallback(
    (href: string, postId: string) => {
      history.replaceState(
        { ...history.state, profilePosts: { userId, shown: shownRef.current, href, postId } },
        '',
      );
    },
    [userId],
  );

  const removePost = useCallback((id: string) => {
    deletedPosts.current.add(id);
    setItems((previous) => previous.filter((post) => post.id !== id));
  }, []);

  if (preview && !firstPageFailed) {
    const post = items[0];

    return post ? (
      <Link to={`/post/${post.id}`}>
        <span>Последний пост</span>
        <strong>{post.title || post.preview || post.content}</strong>
      </Link>
    ) : null;
  }

  if (!items.length && current?.id !== userId && !firstPageFailed)
    return loading ? null : <p>Постов пока нет.</p>;

  return (
    <Space
      direction="vertical"
      style={{
        width: '100%',
        maxWidth: items.length ? 760 : undefined,
        margin: items.length ? '0 auto' : undefined,
        display: 'flex',
      }}
    >
      {items.length > 0 && <Typography.Title level={4}>{'Посты'}</Typography.Title>}
      {!preview && current?.id === userId && <Composer onCreated={() => load()} />}
      {firstPageFailed && (
        <div role="alert">
          Не удалось загрузить посты.{' '}
          <Button loading={loading} onClick={() => load()}>
            Повторить
          </Button>
        </div>
      )}
      {items.slice(0, visible).map((item, index) => (
        <FeedSlot
          key={item.id}
          eager={index < eagerCards}
          restoring={restoreIndex >= 0 && Math.abs(restoreIndex - index) <= eagerCards}
        >
          <FeedCard
            item={item}
            onOpenPost={rememberPosition}
            currentUserId={current?.id}
            onDeleted={removePost}
          />
        </FeedSlot>
      ))}
      {(buffered > 0 || nextCursor) && (
        <Button
          block
          icon={<DownOutlined />}
          loading={loading}
          onClick={() => {
            if (nextCursor && buffered < profilePageSize) load(nextCursor, shown, buffered);
            else setVisible(shown + profilePageSize);
          }}
        >
          {'Загрузить ещё'}
        </Button>
      )}
    </Space>
  );
}

function GuestFeed() {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [finished, setFinished] = useState(false);
  const [failed, setFailed] = useState(false);
  const loadingRef = useRef(false);
  const more = useRef<HTMLDivElement>(null);
  const load = useCallback(async (cursor?: Item) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    setFailed(false);
    try {
      const params = {
        avatarUrls: true,
        before: cursor?.createdAt,
        afterId: cursor?.id,
        afterType: cursor?.type,
      };
      const response = await instanceAxios.get<Item[]>('/api/feed/guest', { params });
      setItems((previous) => (cursor ? [...previous, ...response.data] : response.data));
      setFinished(response.data.length < 20);
    } catch {
      setFailed(true);
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (finished || loading || failed || !items.length || !more.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void load(items[items.length - 1]);
      },
      { rootMargin: '300px' },
    );
    observer.observe(more.current);

    return () => observer.disconnect();
  }, [items, loading, finished, failed, load]);

  return (
    <Space
      direction="vertical"
      size="middle"
      style={{ width: '100%', maxWidth: 760, margin: '0 auto', display: 'flex' }}
    >
      <FeedHeader />
      <Card>
        <Link to="/login" state={{ returnTo: '/feed' }}>
          {'Войдите, чтобы подписываться и публиковать посты'}
        </Link>
      </Card>
      {feedItemsWithAds(items, (item) => (
        <FeedCard item={item} />
      ))}
      {failed ? (
        <div>
          {'Не удалось загрузить ленту.'}{' '}
          <Button loading={loading} onClick={() => void load(items[items.length - 1])}>
            {'Повторить'}
          </Button>
        </div>
      ) : finished ? (
        <Typography.Text>{'Пока больше публикаций нет'}</Typography.Text>
      ) : (
        <div ref={more}>
          <Button loading={loading} onClick={() => void load(items[items.length - 1])}>
            {'Показать ещё'}
          </Button>
        </div>
      )}
    </Space>
  );
}

export default function Feed() {
  const current = useAppSelector(userSelectors.curUser);
  const [items, setItems] = useState<Item[]>([]);
  const [seenMode, setSeenMode] = useState(false);
  const [restore, setRestore] = useState<{ id: string; top: number; shown: number }>();
  const [loading, setLoading] = useState(false);
  const [finished, setFinished] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(new Map<string, Key>());
  const sending = useRef<Promise<boolean>>();
  const sent = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const loadingRef = useRef(false);
  const sessionGeneration = useRef(0);
  const retryRequest = useRef({ reset: true, mode: false });
  const feedSession = useRef('');
  const snapshot = useRef<string | null>(null);
  const lastPage = useRef<Key[]>([]);
  const deletedPosts = useRef(new Set<string>());
  const more = useRef<HTMLDivElement>(null);
  const storageKey = `feed-pending:${current?.id}`;
  const flush = useCallback(() => {
    if (sending.current) return sending.current;
    if (timer.current) clearTimeout(timer.current);
    const generation = sessionGeneration.current;
    const batch = Array.from(pending.current.values()).slice(0, 100);
    if (!batch.length) return;

    async function send() {
      let delay = 500;
      try {
        await instanceAxios.post('/api/feed/views', batch);
        if (generation !== sessionGeneration.current) return false;
        batch.forEach((x) => {
          pending.current.delete(`${x.type}:${x.id}`);
          sent.current.add(`${x.type}:${x.id}`);
          try {
            localStorage.removeItem(`${storageKey}:${x.type}:${x.id}`);
          } catch {
            /* The server has recorded this view. */
          }
        });

        return true;
      } catch {
        delay = 5000;

        return false;
      } finally {
        if (generation === sessionGeneration.current) {
          sending.current = undefined;
          if (pending.current.size) timer.current = setTimeout(() => void flush(), delay);
        }
      }
    }

    sending.current = send();

    return sending.current;
  }, [storageKey]);
  const mark = useCallback(
    (key: Key) => {
      const id = `${key.type}:${key.id}`;
      if (sent.current.has(id) || pending.current.has(id)) return;
      pending.current.set(id, key);
      try {
        localStorage.setItem(`${storageKey}:${id}`, '1');
      } catch {
        /* Network delivery still works without local storage. */
      }

      if (sending.current) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 500);
    },
    [flush, storageKey],
  );
  const load = async (reset = false, mode = seenMode) => {
    if (loadingRef.current) return;
    retryRequest.current = { reset, mode };
    const generation = sessionGeneration.current;
    loadingRef.current = true;
    setLoading(true);
    setFailed(false);
    if (reset) {
      feedSession.current = crypto.randomUUID();
      snapshot.current = null;
      lastPage.current = [];
    }

    try {
      // Unseen requests already exclude pending views. History needs the server write first.
      if (mode) {
        const latest = Array.from(pending.current.keys()).at(-1);
        while (latest && pending.current.has(latest)) {
          if (!(await flush()) || generation !== sessionGeneration.current) break;
        }
      } else if (pending.current.size > 100) await flush();
      else void flush();
      if (generation !== sessionGeneration.current) return;
      if (!mode && pending.current.size > 100) throw new Error('Pending views must be sent first');
      const exclude = [...lastPage.current, ...(mode ? [] : Array.from(pending.current.values()))];
      const response = await instanceAxios.post<{ items: Item[]; before: string }>(
        '/api/feed/list',
        { seen: mode, exclude, sessionId: feedSession.current, before: snapshot.current },
        { params: { avatarUrls: true } },
      );
      if (generation !== sessionGeneration.current) return;
      snapshot.current = response.data.before;
      lastPage.current = response.data.items.map(({ type, id }) => ({ type, id }));
      const incoming = response.data.items.filter(
        (item) => item.type !== 'post' || !deletedPosts.current.has(item.id),
      );
      setItems((previous) => (reset ? incoming : [...previous, ...incoming]));
      if (reset) {
        setSeenMode(mode);
        if (!mode && history.state?.seenFeed) {
          history.replaceState({ ...history.state, seenFeed: undefined }, '');
        }
      }

      setFinished(response.data.items.length < 20);
    } catch {
      if (generation === sessionGeneration.current) setFailed(true);
    } finally {
      if (generation === sessionGeneration.current) {
        loadingRef.current = false;
        setLoading(false);
      }
    }
  };

  const removePost = useCallback((id: string) => {
    deletedPosts.current.add(id);
    setItems((previous) => previous.filter((entry) => entry.type !== 'post' || entry.id !== id));
  }, []);

  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    const generation = sessionGeneration;
    generation.current++;
    if (current?.id) {
      deletedPosts.current.clear();
      sent.current.clear();
      pending.current.clear();
      try {
        const prefix = `${storageKey}:`;
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (!key?.startsWith(prefix)) continue;
          const [type, id] = key.slice(prefix.length).split(':');
          if (type && id) pending.current.set(`${type}:${id}`, { type, id });
        }

        const legacy = JSON.parse(localStorage.getItem(storageKey) ?? '[]') as Key[];
        for (const item of legacy) {
          pending.current.set(`${item.type}:${item.id}`, item);
          localStorage.setItem(`${prefix}${item.type}:${item.id}`, '1');
        }

        localStorage.removeItem(storageKey);
      } catch {
        /* Keep any views already recovered. */
      }

      const saved = history.state?.seenFeed;
      const position = saved?.userId === current.id ? saved : undefined;
      setRestore(position);
      const session = generation.current;
      queueMicrotask(() => {
        if (generation.current === session) void loadRef.current(true, !!position);
      });
    }

    return () => {
      generation.current++;
      sending.current = undefined;
      loadingRef.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [current?.id, storageKey]);
  useLayoutEffect(() => {
    if (!restore || !seenMode || loading || failed || loadingRef.current) return;
    const card = document.getElementById(restore.id);
    // Reordering can move a card into the page just beyond the previous list.
    if (!card && !finished && items.length <= restore.shown) {
      void loadRef.current();

      return;
    }

    const frame = requestAnimationFrame(() => {
      setRestore(undefined);
      if (card) window.scrollBy(0, card.getBoundingClientRect().top - restore.top);
    });

    return () => cancelAnimationFrame(frame);
  }, [restore, seenMode, loading, failed, finished, items]);
  useEffect(() => {
    if (!current?.id || finished || loading || failed || !more.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadRef.current();
      },
      { rootMargin: '300px' },
    );
    observer.observe(more.current);

    return () => observer.disconnect();
  }, [current?.id, finished, loading, failed, items, seenMode]);
  if (!current) return <GuestFeed />;

  return (
    <Space
      direction="vertical"
      size="middle"
      onClickCapture={(event) => {
        if (!seenMode || event.ctrlKey || event.metaKey || event.shiftKey) return;
        const link = (event.target as Element).closest('a');
        const card = link?.closest('[id^="feed-item-"]');
        if (!card || link?.target === '_blank') return;
        const seenFeed = {
          userId: current.id,
          id: card.id,
          top: card.getBoundingClientRect().top,
          shown: items.length,
        };
        history.replaceState({ ...history.state, seenFeed }, '');
      }}
      style={{ width: '100%', maxWidth: 760, margin: '0 auto', display: 'flex' }}
    >
      <div key={current.id}>
        <FeedHeader>
          <Composer onCreated={() => void load(true)} />
        </FeedHeader>
        <ReadingMemory userId={current.id} />
      </div>
      {feedItemsWithAds(
        items,
        (item) => (
          <FeedCard
            item={item}
            onSeen={seenMode ? undefined : mark}
            currentUserId={current.id}
            onDeleted={removePost}
          />
        ),
        restore?.id,
      )}
      {failed ? (
        <div>
          {'Не удалось загрузить ленту.'}{' '}
          <Button
            loading={loading}
            onClick={() => void load(retryRequest.current.reset, retryRequest.current.mode)}
          >
            {'Повторить'}
          </Button>
        </div>
      ) : finished ? (
        <>
          <Typography.Text>{'Вы всё посмотрели'}</Typography.Text>
          <Button disabled={loading} onClick={() => void load(true, !seenMode)}>
            {seenMode ? 'Новые публикации' : 'Посмотреть просмотренное'}
          </Button>
        </>
      ) : (
        <div ref={more}>
          <Button loading={loading} onClick={() => void load()}>
            {'Показать ещё'}
          </Button>
        </div>
      )}
    </Space>
  );
}
