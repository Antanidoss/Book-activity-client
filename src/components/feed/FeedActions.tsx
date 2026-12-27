import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, matchPath, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Button, Input } from 'antd';
import { Comment as AntComment } from '@ant-design/compatible';
import {
  CommentOutlined,
  EyeOutlined,
  LikeOutlined,
  LikeTwoTone,
  UserOutlined,
} from '@ant-design/icons';
import { instanceAxios } from 'api/instanceAxios';
import { bookNoteApi } from 'api/bookNotes';
import { bookOpinionApi } from 'api/bookOpinions';
import { FeedSlotContext } from './FeedSlot';
import { feedAvatarSrc, type FeedAvatar } from './feedAvatar';
import './comments.css';

type Item = {
  type: string;
  id: string;
  userId: string;
  bookId?: string;
  commentCount?: number;
  viewCount?: number;
  likesCount?: number;
  hasLike?: boolean;
};
type Comment = FeedAvatar & {
  id: string;
  userId: string;
  userName: string;
  parentId?: string;
  text: string;
  createdAt?: string;
  likesCount?: number;
  hasLike?: boolean;
};
type CommentPage = { items: Comment[]; totalCount: number; focused?: Comment | null };
type PageRequest = { skip: number; focus?: string };

export function FeedActions({ item, userId }: { item: Item; userId?: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const signIn = () =>
    navigate('/login', { state: { returnTo: location.pathname + location.search } });
  const [likes, setLikes] = useState<{ count: number; liked: boolean }>();
  const likeSource = useRef({ item, userId });
  const [busy, setBusy] = useState(false);
  const [likeError, setLikeError] = useState(false);
  const [likeAttempt, setLikeAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [nextSkip, setNextSkip] = useState(0);
  const [loading, setLoading] = useState(false);
  const [commentCount, setCommentCount] = useState(item.commentCount ?? 0);
  const [draft, setDraft] = useState({ text: '', reply: '' });
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [pendingLikes, setPendingLikes] = useState<string[]>([]);
  const commentRequest = useRef(0);
  const loadingComments = useRef<PageRequest | null>(null);
  const scrolledTo = useRef<string | null>(null);
  const [error, setError] = useState(false);
  const slot = React.useContext(FeedSlotContext);
  const pinned = !!(busy || open || loading || draft.text || draft.reply || pendingLikes.length);
  React.useLayoutEffect(() => {
    slot?.setPinned(pinned);
  }, [slot, pinned]);

  const likeUrl =
    item.type === 'post'
      ? `/api/feed/posts/${item.id}/like`
      : `/api/feed/${item.type}/${item.id}/like`;
  const commentsUrl = `/api/feed/posts/${item.id}/comments`;

  useEffect(() => {
    setLikeError(false);
    setLikes(undefined);

    // A profile or post can stay mounted when the signed-in viewer changes.
    if (likeSource.current.item !== item) likeSource.current = { item, userId };
    else if (likeSource.current.userId !== userId) likeSource.current.userId = undefined;
    if (!userId) return;
    const saved = slot?.summary.current;
    if (saved?.item === item && saved.userId === userId && saved.likes) {
      setLikes(saved.likes);

      return;
    }

    if (
      likeSource.current.userId === userId &&
      typeof item.likesCount === 'number' &&
      typeof item.hasLike === 'boolean'
    ) {
      setLikes({ count: item.likesCount, liked: item.hasLike });

      return;
    }

    let active = true;
    void instanceAxios
      .get(likeUrl)
      .then(({ data }) => {
        if (!active) return;
        if (typeof data?.count === 'number' && typeof data.liked === 'boolean') setLikes(data);
        else setLikeError(true);
      })
      .catch(() => {
        if (active) setLikeError(true);
      });

    return () => {
      active = false;
    };
  }, [item, likeUrl, userId, likeAttempt, slot]);

  useEffect(() => {
    const saved = slot?.summary.current;
    setCommentCount(saved?.item === item ? saved.commentCount : (item.commentCount ?? 0));
  }, [item, slot]);

  useEffect(() => {
    if (slot && (likes || !userId)) slot.summary.current = { item, userId, likes, commentCount };
  }, [slot, item, userId, likes, commentCount]);

  const loadComments = useCallback(
    async (params: PageRequest) => {
      const request = ++commentRequest.current;
      loadingComments.current = params;
      setLoading(true);
      try {
        const { data } = await instanceAxios.get<CommentPage | Comment[]>(commentsUrl, {
          params: { ...params, avatarUrls: true },
        });
        if (request !== commentRequest.current) return;
        const { items, focused, totalCount }: CommentPage = Array.isArray(data)
          ? { items: data, totalCount: data.length }
          : data;
        const skip = Array.isArray(data) ? 0 : params.skip;
        setComments((previous) => {
          // A linked or newly posted reply can arrive before its page.
          const page = [...previous.slice(0, skip), ...items];
          const ids = new Set(page.map((comment) => comment.id));
          if (focused) ids.add(focused.id);
          const extras = skip ? previous.slice(skip).filter((comment) => !ids.has(comment.id)) : [];

          return focused ? [...page, ...extras, focused] : [...page, ...extras];
        });
        setNextSkip(skip + items.length);
        setCommentCount(totalCount);
        setError(false);
      } catch {
        if (request === commentRequest.current) setError(true);
      } finally {
        if (request === commentRequest.current) {
          loadingComments.current = null;
          setLoading(false);
        }
      }
    },
    [commentsUrl],
  );

  const commentId =
    item.type === 'post' &&
    matchPath('/post/:id', location.pathname)?.params.id?.toLowerCase() === item.id.toLowerCase()
      ? new URLSearchParams(location.search).get('comment')?.toLowerCase()
      : null;
  const target =
    commentId && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(commentId) ? commentId : null;

  useEffect(() => {
    setLoading(false);

    return () => {
      commentRequest.current += 1;
      loadingComments.current = null;
    };
  }, [commentsUrl]);

  useEffect(() => {
    scrolledTo.current = null;
    if (target) {
      setOpen(true);
      setExpanded({});
      void loadComments({ skip: 0, focus: target });
    }
  }, [loadComments, target]);

  useEffect(() => {
    if (!open || !target || scrolledTo.current === target) return;
    const element = document.getElementById('comment-' + target);
    if (element) {
      element.scrollIntoView?.({ block: 'center' });
      scrolledTo.current = target;
    }
  }, [comments, expanded, open, target]);

  const toggleLike = async () => {
    if (!userId) {
      signIn();

      return;
    }

    if (busy || !likes) return;
    setBusy(true);
    try {
      if (item.type === 'post') {
        if (likes.liked) await instanceAxios.delete(likeUrl);
        else await instanceAxios.post(likeUrl);
      } else if (item.type === 'quote') {
        if (likes.liked) await bookNoteApi.removeLike(item.id);
        else await bookNoteApi.addLike(item.id);
      } else if (item.type === 'review' && item.bookId) {
        if (likes.liked) await bookOpinionApi.removeLike(item.bookId, item.userId, item.id);
        else await bookOpinionApi.addLike(item.bookId, item.userId, item.id);
      } else return;
      setLikes((current) =>
        current === likes
          ? { liked: !likes.liked, count: Math.max(0, likes.count + (likes.liked ? -1 : 1)) }
          : current,
      );
    } catch {
      /* API reports the error. */
    } finally {
      setBusy(false);
    }
  };

  const toggleCommentLike = async (comment: Comment) => {
    if (!userId) {
      signIn();

      return;
    }

    if (pendingLikes.includes(comment.id)) return;
    setPendingLikes((pending) => [...pending, comment.id]);
    try {
      const url = commentsUrl + '/' + comment.id + '/like';
      if (comment.hasLike) await instanceAxios.delete(url);
      else await instanceAxios.post(url);
      const hasLike = !comment.hasLike;
      setComments((items) =>
        items.map((c) =>
          c.id === comment.id && !!c.hasLike !== hasLike
            ? {
                ...c,
                hasLike,
                likesCount: Math.max(0, (c.likesCount ?? 0) + (hasLike ? 1 : -1)),
              }
            : c,
        ),
      );
      // Replace a pending snapshot that may predate this confirmed reaction.
      if (loadingComments.current) void loadComments(loadingComments.current);
    } catch {
      /* API reports the error. */
    } finally {
      setPendingLikes((pending) => pending.filter((id) => id !== comment.id));
    }
  };

  const { avatars, replies, targetParents } = useMemo(() => {
    const avatars = new Map<string, string>();
    const replies = new Map<string | undefined, Comment[]>();
    const parents = new Map(comments.map((comment) => [comment.id, comment.parentId]));
    for (const comment of comments) {
      const avatar = feedAvatarSrc(comment);
      if (avatar) avatars.set(comment.userId, avatar);

      const parent =
        comment.parentId && parents.has(comment.parentId) ? comment.parentId : undefined;
      if (!replies.has(parent)) replies.set(parent, []);
      replies.get(parent)!.push(comment);
    }

    const targetParents = new Set<string>();
    let ancestor = target && parents.get(target);
    while (ancestor && !targetParents.has(ancestor)) {
      targetParents.add(ancestor);
      ancestor = parents.get(ancestor);
    }

    return { avatars, replies, targetParents };
  }, [comments, target]);

  const renderComments = (parentId?: string, depth = 0): React.ReactNode =>
    replies.get(parentId)?.map((c) => {
      const children = replies.get(c.id) ?? [];
      const isExpanded = depth === 0 || (expanded[c.id] ?? targetParents.has(c.id));

      return (
        <AntComment
          key={c.id}
          author={<Link to={'/profile?userId=' + c.userId}>{c.userName}</Link>}
          datetime={
            c.createdAt && (
              <time dateTime={c.createdAt}>{new Date(c.createdAt).toLocaleString('ru-RU')}</time>
            )
          }
          avatar={<Avatar src={avatars.get(c.userId)} icon={<UserOutlined />} />}
          content={
            <div
              id={'comment-' + c.id}
              style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
            >
              {c.text}
            </div>
          }
          actions={[
            <Button
              key="like"
              size="small"
              aria-label={c.hasLike ? 'Убрать лайк с комментария' : 'Лайк комментарию'}
              aria-pressed={!!c.hasLike}
              disabled={pendingLikes.includes(c.id)}
              onClick={() => void toggleCommentLike(c)}
            >
              {c.hasLike ? <LikeTwoTone /> : <LikeOutlined />} {c.likesCount ?? 0}
            </Button>,
            <Button
              key="reply"
              type="link"
              size="small"
              style={{ padding: 0 }}
              onClick={() =>
                userId ? setDraft((current) => ({ ...current, reply: c.id })) : signIn()
              }
            >
              {'Ответить'}
            </Button>,
            ...(depth > 0 && children.length
              ? [
                  <Button
                    key="expand"
                    type="link"
                    size="small"
                    style={{ padding: 0 }}
                    aria-expanded={isExpanded}
                    onClick={() => setExpanded((items) => ({ ...items, [c.id]: !isExpanded }))}
                  >
                    {isExpanded ? 'Свернуть ответы' : 'Показать ответы (' + children.length + ')'}
                  </Button>,
                ]
              : []),
          ]}
        >
          {isExpanded && children.length > 0 ? renderComments(c.id, depth + 1) : null}
        </AntComment>
      );
    });

  return (
    <div className="feed-actions">
      <Button
        aria-label={likes?.liked ? 'Убрать лайк' : 'Нравится'}
        disabled={busy || (!!userId && !likes)}
        aria-pressed={likes?.liked ?? false}
        onClick={toggleLike}
      >
        {likes?.liked ? <LikeTwoTone /> : <LikeOutlined />} {userId ? likes?.count : null}
      </Button>
      {likeError && (
        <Button type="link" onClick={() => setLikeAttempt((n) => n + 1)}>
          {'Повторить загрузку лайков'}
        </Button>
      )}
      {item.type === 'post' && (
        <Button
          aria-label={'Комментарии'}
          aria-expanded={open}
          icon={<CommentOutlined />}
          onClick={() => {
            if (!open) void loadComments({ skip: 0, focus: target ?? undefined });
            setOpen(!open);
          }}
        >
          {commentCount}
        </Button>
      )}
      {item.viewCount != null && (
        <span className="feed-view-count">
          <EyeOutlined aria-label={'Просмотры'} /> {item.viewCount}
        </span>
      )}
      {item.type === 'post' && open && (
        <div className="feed-comments">
          {error && <div role="alert">{'Не удалось загрузить комментарии'}</div>}
          {renderComments()}
          {comments.length < commentCount && (
            <Button
              type="link"
              disabled={loading || busy}
              onClick={() => void loadComments({ skip: nextSkip })}
            >
              {'Показать ещё комментарии'}
            </Button>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!draft.text.trim() || busy) return;
              setBusy(true);
              try {
                const { text, reply } = draft;
                const response = await instanceAxios.post<{ id: string }>(commentsUrl, {
                  text,
                  parentId: reply || null,
                });
                setCommentCount((count) => count + 1);
                if (reply) setExpanded((items) => ({ ...items, [reply]: true }));
                setDraft((current) => (current === draft ? { text: '', reply: '' } : current));
                await loadComments({ skip: nextSkip, focus: response?.data?.id });
              } catch {
                /* API reports the error. */
              } finally {
                setBusy(false);
              }
            }}
          >
            {draft.reply && (
              <div>
                {'Ответ на комментарий'}{' '}
                <Button
                  type="link"
                  size="small"
                  onClick={() => setDraft((current) => ({ ...current, reply: '' }))}
                >
                  {'Отменить'}
                </Button>
              </div>
            )}
            <Input.TextArea
              aria-label={'Комментарий'}
              value={draft.text}
              maxLength={2000}
              onFocus={() => {
                if (!userId) signIn();
              }}
              onChange={(event) => {
                const text = event.target.value;
                setDraft((current) => ({ ...current, text }));
              }}
              style={{ display: 'block', width: '100%', marginTop: 10 }}
            />
            <Button
              htmlType="submit"
              disabled={busy || (!!userId && !draft.text.trim())}
              onClick={() => {
                if (!userId) signIn();
              }}
            >
              {'Отправить'}
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
