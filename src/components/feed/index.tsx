import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Avatar, Button, Card, Modal, Select, Space, Typography } from 'antd';
import { BookOutlined, UserOutlined, DownOutlined } from '@ant-design/icons';
import { useLazyQuery } from '@apollo/client';
import { Link, useParams } from 'react-router-dom';
import { instanceAxios } from 'api/instanceAxios';
import { GET_BOOKS } from 'query/books';
import { useLanguage } from 'app/language';
import { userSelectors, useAppSelector } from 'store';
import { quoteStyle } from 'components/common/quoteStyle';
import { FeedActions } from './FeedActions';
import styles from './bookMention.module.css';

type Part = { text: string; bold?: boolean; italic?: boolean; heading?: boolean };
type Item = {
  type: string;
  id: string;
  userId: string;
  userName: string;
  avatarDataBase64?: string;
  commentCount?: number;
  content: string;
  createdAt: string;
  bookId?: string;
  bookTitle?: string;
  books?: { id: string; title: string; imageDataBase64?: string }[];
  following: boolean;
  grade?: number;
};
type Key = { type: string; id: string };

function PostText({ content }: { content: string }) {
  try {
    const parts = JSON.parse(content) as Part[];

    const groups: Part[][] = [];
    parts.forEach((part) => {
      const last = groups[groups.length - 1];
      if (last && !!last[0].heading === !!part.heading) last.push(part);
      else groups.push([part]);
    });

    return (
      <div style={{ whiteSpace: 'pre-wrap', fontSize: 18, lineHeight: 1.6 }}>
        {groups.map((group, index) => {
          const text = group.map((p, i) => (
            <span
              key={i}
              style={{
                fontWeight: p.bold ? 'bold' : undefined,
                fontStyle: p.italic ? 'italic' : undefined,
              }}
            >
              {p.text}
            </span>
          ));

          return group[0].heading ? (
            <span
              key={index}
              role="heading"
              aria-level={3}
              aria-label={group.map((part) => part.text).join('')}
              style={{ fontSize: '1.3em', fontWeight: 'bold' }}
            >
              {text}
            </span>
          ) : (
            <span key={index}>{text}</span>
          );
        })}
      </div>
    );
  } catch {
    return <p style={{ whiteSpace: 'pre-wrap', fontSize: 18, lineHeight: 1.6 }}>{content}</p>;
  }
}

function Composer({ onCreated }: { onCreated: () => void }) {
  const { language } = useLanguage();
  const ru = language === 'ru';
  const editor = useRef<HTMLDivElement>(null);
  const [bookIds, setBookIds] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [bookPickerOpen, setBookPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, { data }] = useLazyQuery(GET_BOOKS);
  const submit = async () => {
    const parts: Part[] = [];
    const visit = (node: Node, bold = false, italic = false, heading = false) => {
      if (node.nodeType === Node.TEXT_NODE)
        parts.push({ text: node.textContent ?? '', bold, italic, ...(heading && { heading }) });
      else if (node instanceof HTMLElement) {
        const b = bold || node.tagName === 'B' || node.tagName === 'STRONG';
        const i = italic || node.tagName === 'I' || node.tagName === 'EM';
        const h = heading || node.tagName === 'H3';
        if (node.tagName === 'BR') parts.push({ text: '\n', bold: b, italic: i });
        else {
          if ((node.tagName === 'DIV' || node.tagName === 'H3') && parts.length)
            parts.push({ text: '\n' });
          node.childNodes.forEach((child) => visit(child, b, i, h));
        }
      }
    };

    editor.current?.childNodes.forEach((n) => visit(n));
    if (!parts.some((p) => p.text.trim())) return;
    setSaving(true);
    try {
      await instanceAxios.post('/api/feed/posts', { content: JSON.stringify(parts), bookIds });
      if (editor.current) editor.current.innerHTML = '';
      setBookIds([]);
      setOpen(false);
      onCreated();
    } catch {
      /* API reports the error. */
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button type="primary" onClick={() => setOpen(true)}>
        {ru ? 'Создать пост' : 'Create post'}
      </Button>
      <Modal
        title={ru ? 'Новый пост' : 'New post'}
        open={open}
        onCancel={() => {
          setBookPickerOpen(false);
          setOpen(false);
        }}
        closable={!saving}
        maskClosable={!saving}
        keyboard={!saving}
        footer={null}
      >
        <Space style={{ marginBottom: 8 }}>
          <Button
            disabled={saving}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => document.execCommand('formatBlock', false, 'h3')}
            aria-label={ru ? 'Заголовок' : 'Heading'}
          >
            H
          </Button>
          <Button
            disabled={saving}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => document.execCommand('bold')}
            aria-label={ru ? 'Жирный' : 'Bold'}
          >
            <b>B</b>
          </Button>
          <Button
            disabled={saving}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => document.execCommand('italic')}
            aria-label={ru ? 'Курсив' : 'Italic'}
          >
            <i>I</i>
          </Button>
        </Space>
        <div
          ref={editor}
          contentEditable={!saving}
          role="textbox"
          aria-label={ru ? 'Текст поста' : 'Post text'}
          aria-multiline="true"
          aria-disabled={saving}
          suppressContentEditableWarning
          style={{
            minHeight: 100,
            border: '1px solid #aaa',
            borderRadius: 6,
            padding: 8,
            whiteSpace: 'pre-wrap',
          }}
          onPaste={(e) => {
            e.preventDefault();
            document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
          }}
        />
        <Space wrap style={{ marginTop: 12 }}>
          <Select
            mode="multiple"
            maxCount={20}
            disabled={saving}
            showSearch
            allowClear
            filterOption={false}
            open={bookPickerOpen}
            onOpenChange={setBookPickerOpen}
            onSelect={() => setBookPickerOpen(false)}
            value={bookIds}
            onChange={setBookIds}
            placeholder={ru ? 'Упомянуть книги' : 'Mention books'}
            aria-label={ru ? 'Упомянуть книги' : 'Mention books'}
            style={{ minWidth: 230, maxWidth: '100%' }}
            onFocus={() => search({ variables: { skip: 0, take: 10 } })}
            onSearch={(value) =>
              search({ variables: { skip: 0, take: 10, filter: { title: { contains: value } } } })
            }
            options={(data?.books?.items ?? []).map((b: { id: string; title: string }) => ({
              value: b.id,
              label: b.title,
            }))}
          />
          <Button type="primary" loading={saving} onClick={submit}>
            {ru ? 'Опубликовать' : 'Publish'}
          </Button>
        </Space>
      </Modal>
    </>
  );
}

export function FeedCard({
  item,
  onSeen,
  currentUserId,
  onDeleted,
}: {
  item: Item;
  onSeen?: (key: Key) => void;
  currentUserId?: string;
  onDeleted?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { language } = useLanguage();
  const ru = language === 'ru';
  useEffect(() => {
    const element = ref.current;
    if (!element || !onSeen) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = () => {
      const r = element.getBoundingClientRect();
      const visible = Math.max(0, Math.min(r.bottom, window.innerHeight) - Math.max(0, r.top));
      const enough =
        !document.hidden &&
        r.height > 0 &&
        visible > 0 &&
        visible >= Math.min(r.height, window.innerHeight) / 2;
      if (enough && !timer)
        timer = setTimeout(() => {
          timer = undefined;
          onSeen({ type: item.type, id: item.id });
        }, 2000);
      if (!enough && timer) {
        clearTimeout(timer);
        timer = undefined;
      }
    };

    const observer = new IntersectionObserver(check, { threshold: [0, 0.5, 1] });
    observer.observe(element);
    window.addEventListener('scroll', check);
    window.addEventListener('resize', check);
    document.addEventListener('visibilitychange', check);
    check();

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
      document.removeEventListener('visibilitychange', check);
      if (timer) clearTimeout(timer);
    };
  }, [item.id, item.type, onSeen]);
  const books = item.books?.length
    ? item.books
    : item.bookId && item.bookTitle
      ? [{ id: item.bookId, title: item.bookTitle, imageDataBase64: undefined }]
      : [];

  return (
    <div ref={ref}>
      <Card>
        <Space align="center">
          <Link to={`/profile?userId=${item.userId}`} aria-label={item.userName}>
            <Avatar
              src={
                item.avatarDataBase64 ? `data:image/png;base64,${item.avatarDataBase64}` : undefined
              }
              icon={<UserOutlined />}
            />
          </Link>
          <Link to={`/profile?userId=${item.userId}`}>{item.userName}</Link>
        </Space>
        <br />
        <Typography.Text type="secondary">
          <time dateTime={item.createdAt} title={new Date(item.createdAt).toLocaleString()}>
            {new Date(item.createdAt).toLocaleString(ru ? 'ru-RU' : 'en-US', {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </time>{' '}
          ·{' '}
          {item.type === 'post' ? (
            <Link to={`/post/${item.id}`}>{ru ? 'Пост' : 'Post'}</Link>
          ) : item.type === 'quote' ? (
            ru ? (
              'Цитата'
            ) : (
              'Quote'
            )
          ) : ru ? (
            'Отзыв'
          ) : (
            'Review'
          )}
          {!item.following && onSeen ? (ru ? ' · Рекомендация' : ' · Suggested') : ''}
        </Typography.Text>
        {item.type === 'post' ? (
          <PostText content={item.content} />
        ) : (
          <p style={item.type === 'quote' ? quoteStyle : { whiteSpace: 'pre-wrap' }}>
            {item.content}
          </p>
        )}
        {books.length > 0 && (
          <Space direction="vertical" style={{ width: '100%' }}>
            {books.map((book) => (
              <Link
                key={book.id}
                to={`/book?bookId=${book.id}`}
                aria-label={book.title}
                className={styles.bookMention}
              >
                {book.imageDataBase64 ? (
                  <img
                    src={`data:image/png;base64,${book.imageDataBase64}`}
                    alt={book.title}
                    style={{ width: 54, height: 76, objectFit: 'cover', borderRadius: 6 }}
                  />
                ) : (
                  <Avatar shape="square" size={80} icon={<BookOutlined />} />
                )}
                <strong>{book.title}</strong>
                {item.type === 'review' && item.bookId === book.id && item.grade != null && (
                  <span>
                    {ru ? 'Оценка' : 'Rating'}: {item.grade}/5
                  </span>
                )}
              </Link>
            ))}
          </Space>
        )}
        {item.type === 'review' && !item.bookId && item.grade != null && (
          <p>
            {ru ? 'Оценка' : 'Rating'}: {item.grade}/5
          </p>
        )}
        <FeedActions item={item} userId={currentUserId} ru={ru} />
        {item.type === 'post' && item.userId === currentUserId && (
          <Button
            danger
            style={{ marginTop: 12 }}
            onClick={async () => {
              try {
                await instanceAxios.delete(`/api/feed/posts/${item.id}`);
                onDeleted?.();
              } catch {
                /* API reports the error. */
              }
            }}
          >
            {ru ? 'Удалить' : 'Delete'}
          </Button>
        )}
      </Card>
    </div>
  );
}

export function PostPage() {
  const { id } = useParams();
  const [item, setItem] = useState<Item>();
  const [error, setError] = useState(false);
  const current = useAppSelector(userSelectors.curUser);
  const { language } = useLanguage();
  useEffect(() => {
    let active = true;
    setError(false);
    void instanceAxios
      .get<Item>(`/api/feed/post/${id}`)
      .then((r) => {
        if (active) setItem(r.data);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
    };
  }, [id]);
  if (error) return <Card>{language === 'ru' ? 'Пост недоступен' : 'Post unavailable'}</Card>;
  if (!item || item.id.toLowerCase() !== id?.toLowerCase())
    return <Card>{language === 'ru' ? 'Загрузка…' : 'Loading…'}</Card>;

  return (
    <FeedCard
      item={item}
      currentUserId={current?.id}
      onDeleted={() => {
        setItem(undefined);
        setError(true);
      }}
    />
  );
}

export function ProfilePosts({ userId }: { userId: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [visible, setVisible] = useState(4);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const current = useAppSelector(userSelectors.curUser);
  const { language } = useLanguage();
  const requestVersion = useRef(0);
  const load = useCallback(
    (cursor?: Item) => {
      const version = ++requestVersion.current;
      setLoading(true);
      void instanceAxios
        .get<Item[]>(`/api/feed/posts/${userId}`, {
          params: cursor ? { before: cursor.createdAt, afterId: cursor.id } : {},
        })
        .then((r) => {
          if (version !== requestVersion.current) return;
          setItems((previous) => (cursor ? [...previous, ...r.data] : r.data));
          if (!cursor) setVisible(4);
          setHasMore(r.data.length === 20);
        })
        .catch(() => {})
        .finally(() => {
          if (version === requestVersion.current) setLoading(false);
        });
    },
    [userId],
  );
  useEffect(() => {
    load();
  }, [load]);

  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Typography.Title level={4}>{language === 'ru' ? 'Посты' : 'Posts'}</Typography.Title>
      {current?.id === userId && <Composer onCreated={() => load()} />}
      {items.slice(0, visible).map((item) => (
        <FeedCard key={item.id} item={item} currentUserId={current?.id} onDeleted={() => load()} />
      ))}
      {(visible < items.length || hasMore) && (
        <Button
          block
          icon={<DownOutlined />}
          loading={loading}
          onClick={() => {
            setVisible((n) => n + 4);
            if (visible >= items.length) load(items[items.length - 1]);
          }}
        >
          {language === 'ru' ? 'Загрузить ещё' : 'Load more'}
        </Button>
      )}
    </Space>
  );
}

function GuestFeed() {
  const { language } = useLanguage();
  const ru = language === 'ru';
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
      const params = cursor
        ? { before: cursor.createdAt, afterId: cursor.id, afterType: cursor.type }
        : {};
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
      <Typography.Title level={2}>{ru ? 'Лента' : 'Feed'}</Typography.Title>
      <Card>
        <Link to="/login" state={{ returnTo: '/feed' }}>
          {ru
            ? 'Войдите, чтобы подписываться и публиковать посты'
            : 'Sign in to follow readers and publish posts'}
        </Link>
      </Card>
      {items.map((item) => (
        <FeedCard key={`${item.type}:${item.id}`} item={item} />
      ))}
      {failed ? (
        <div>
          {ru ? 'Не удалось загрузить ленту.' : 'Could not load feed.'}{' '}
          <Button loading={loading} onClick={() => void load(items[items.length - 1])}>
            {ru ? 'Повторить' : 'Try again'}
          </Button>
        </div>
      ) : finished ? (
        <Typography.Text>
          {ru ? 'Пока больше публикаций нет' : 'No more posts for now'}
        </Typography.Text>
      ) : (
        <div ref={more}>
          <Button loading={loading} onClick={() => void load(items[items.length - 1])}>
            {ru ? 'Показать ещё' : 'Load more'}
          </Button>
        </div>
      )}
    </Space>
  );
}

export default function Feed() {
  const current = useAppSelector(userSelectors.curUser);
  const { language } = useLanguage();
  const ru = language === 'ru';
  const [items, setItems] = useState<Item[]>([]);
  const [seenMode, setSeenMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [finished, setFinished] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(new Map<string, Key>());
  const sent = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const loadingRef = useRef(false);
  const sessionGeneration = useRef(0);
  const retryRequest = useRef({ reset: true, mode: false });
  const feedSession = useRef('');
  const snapshot = useRef<string | null>(null);
  const lastPage = useRef<Key[]>([]);
  const more = useRef<HTMLDivElement>(null);
  const storageKey = `feed-pending:${current?.id}`;
  const flush = useCallback(async () => {
    const generation = sessionGeneration.current;
    const batch = Array.from(pending.current.values()).slice(0, 100);
    if (!batch.length) return;
    try {
      await instanceAxios.post('/api/feed/views', batch);
      if (generation !== sessionGeneration.current) return;
      batch.forEach((x) => {
        pending.current.delete(`${x.type}:${x.id}`);
        sent.current.add(`${x.type}:${x.id}`);
        try {
          localStorage.removeItem(`${storageKey}:${x.type}:${x.id}`);
        } catch {
          /* The server has recorded this view. */
        }
      });
      if (pending.current.size) timer.current = setTimeout(() => void flush(), 500);
    } catch {
      if (generation === sessionGeneration.current)
        timer.current = setTimeout(() => void flush(), 5000);
    }
  }, [storageKey]);
  const mark = useCallback(
    (key: Key) => {
      const id = `${key.type}:${key.id}`;
      if (!sent.current.has(id)) {
        pending.current.set(id, key);
        try {
          localStorage.setItem(`${storageKey}:${id}`, '1');
        } catch {
          /* Network delivery still works without local storage. */
        }
      }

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
      await flush();
      if (generation !== sessionGeneration.current) return;
      if (!mode && pending.current.size > 100) throw new Error('Pending views must be sent first');
      const exclude = [...lastPage.current, ...(mode ? [] : Array.from(pending.current.values()))];
      const response = await instanceAxios.post<{ items: Item[]; before: string }>(
        '/api/feed/list',
        { seen: mode, exclude, sessionId: feedSession.current, before: snapshot.current },
      );
      if (generation !== sessionGeneration.current) return;
      snapshot.current = response.data.before;
      lastPage.current = response.data.items.map(({ type, id }) => ({ type, id }));
      setItems((previous) => (reset ? response.data.items : [...previous, ...response.data.items]));
      if (reset) setSeenMode(mode);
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

  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    const generation = sessionGeneration;
    generation.current++;
    if (current?.id) {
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

      void loadRef.current(true);
    }

    return () => {
      generation.current++;
      loadingRef.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [current?.id, storageKey]);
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
      style={{ width: '100%', maxWidth: 760, margin: '0 auto', display: 'flex' }}
    >
      <Typography.Title level={2}>{ru ? 'Лента' : 'Feed'}</Typography.Title>
      <Composer onCreated={() => void load(true)} />
      {items.map((item) => (
        <FeedCard
          key={`${item.type}:${item.id}`}
          item={item}
          onSeen={seenMode ? undefined : mark}
          currentUserId={current.id}
          onDeleted={() => void load(true)}
        />
      ))}
      {failed ? (
        <div>
          {ru ? 'Не удалось загрузить ленту.' : 'Could not load feed.'}{' '}
          <Button
            loading={loading}
            onClick={() => void load(retryRequest.current.reset, retryRequest.current.mode)}
          >
            {ru ? 'Повторить' : 'Try again'}
          </Button>
        </div>
      ) : finished ? (
        <>
          <Typography.Text>{ru ? 'Вы всё посмотрели' : 'You are all caught up'}</Typography.Text>
          <Button disabled={loading} onClick={() => void load(true, !seenMode)}>
            {seenMode
              ? ru
                ? 'Новые публикации'
                : 'New posts'
              : ru
                ? 'Посмотреть просмотренное'
                : 'View seen posts'}
          </Button>
        </>
      ) : (
        <div ref={more}>
          <Button loading={loading} onClick={() => void load()}>
            {ru ? 'Показать ещё' : 'Load more'}
          </Button>
        </div>
      )}
    </Space>
  );
}
