import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import './comments.css';

type Item = {
  type: string;
  id: string;
  userId: string;
  bookId?: string;
  commentCount?: number;
  viewCount?: number;
};
type Comment = {
  id: string;
  userId: string;
  userName: string;
  parentId?: string;
  text: string;
  avatarDataBase64?: string;
  createdAt?: string;
  likesCount?: number;
  hasLike?: boolean;
};

export function FeedActions({ item, userId }: { item: Item; userId?: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const signIn = () =>
    navigate('/login', { state: { returnTo: location.pathname + location.search } });
  const [likes, setLikes] = useState({ count: 0, liked: false });
  const [busy, setBusy] = useState(false);
  const [likeLoaded, setLikeLoaded] = useState(false);
  const [likeError, setLikeError] = useState(false);
  const [likeAttempt, setLikeAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [commentCount, setCommentCount] = useState(item.commentCount ?? 0);
  const [draft, setDraft] = useState({ text: '', reply: '' });
  const [expanded, setExpanded] = useState<string[]>([]);
  const [pendingLikes, setPendingLikes] = useState<string[]>([]);
  const commentRequest = useRef(0);
  const loadingComments = useRef(false);
  const scrolledTo = useRef<string | null>(null);
  const [error, setError] = useState(false);
  const likeUrl =
    item.type === 'post'
      ? `/api/feed/posts/${item.id}/like`
      : `/api/feed/${item.type}/${item.id}/like`;
  const commentsUrl = `/api/feed/posts/${item.id}/comments`;

  useEffect(() => {
    let active = true;
    setLikeLoaded(false);
    setLikeError(false);
    if (userId)
      void instanceAxios
        .get(likeUrl)
        .then((r) => {
          if (active && typeof r.data?.count === 'number') {
            setLikes(r.data);
            setLikeLoaded(true);
          }
        })
        .catch(() => {
          if (active) setLikeError(true);
        });

    return () => {
      active = false;
    };
  }, [likeUrl, userId, likeAttempt]);

  useEffect(() => {
    setCommentCount(item.commentCount ?? 0);
  }, [item.id, item.commentCount]);

  const loadComments = useCallback(async () => {
    const request = ++commentRequest.current;
    loadingComments.current = true;
    try {
      const r = await instanceAxios.get<Comment[]>(commentsUrl);
      if (request !== commentRequest.current) return;
      setComments(r.data);
      setCommentCount(r.data.length);
      setError(false);
    } catch {
      if (request === commentRequest.current) setError(true);
    } finally {
      if (request === commentRequest.current) loadingComments.current = false;
    }
  }, [commentsUrl]);

  const target =
    item.type === 'post' &&
    matchPath('/post/:id', location.pathname)?.params.id?.toLowerCase() === item.id.toLowerCase()
      ? new URLSearchParams(location.search).get('comment')
      : null;
  useEffect(() => {
    scrolledTo.current = null;
    if (target) {
      setOpen(true);
      void loadComments();
    }

    return () => {
      commentRequest.current += 1;
      loadingComments.current = false;
    };
  }, [loadComments, target]);

  useEffect(() => {
    if (!open || !target || scrolledTo.current === target) return;
    const element = document.getElementById('comment-' + target);
    if (element) {
      element.scrollIntoView?.({ block: 'center' });
      scrolledTo.current = target;
    } else if (!expanded.includes(target) && comments.some((comment) => comment.id === target)) {
      setExpanded(comments.map((comment) => comment.id));
    }
  }, [comments, expanded, open, target]);

  const toggleLike = async () => {
    if (!userId) {
      signIn();

      return;
    }

    if (busy) return;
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
      setLikes((old) => ({
        liked: !old.liked,
        count: Math.max(0, old.count + (old.liked ? -1 : 1)),
      }));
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
      if (loadingComments.current) void loadComments();
    } catch {
      /* API reports the error. */
    } finally {
      setPendingLikes((pending) => pending.filter((id) => id !== comment.id));
    }
  };

  const renderComments = (parentId?: string, depth = 0): React.ReactNode =>
    comments
      .filter((c) => (c.parentId || undefined) === parentId)
      .map((c) => {
        const children = comments.filter((child) => child.parentId === c.id);
        const isExpanded = depth === 0 || expanded.includes(c.id);

        return (
          <AntComment
            key={c.id}
            author={<Link to={'/profile?userId=' + c.userId}>{c.userName}</Link>}
            datetime={
              c.createdAt && (
                <time dateTime={c.createdAt}>{new Date(c.createdAt).toLocaleString('ru-RU')}</time>
              )
            }
            avatar={
              <Avatar
                src={c.avatarDataBase64 ? 'data:image/png;base64,' + c.avatarDataBase64 : undefined}
                icon={<UserOutlined />}
              />
            }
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
                      onClick={() =>
                        setExpanded((items) =>
                          isExpanded ? items.filter((id) => id !== c.id) : [...items, c.id],
                        )
                      }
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
        aria-label={likes.liked ? 'Убрать лайк' : 'Нравится'}
        disabled={busy || (!!userId && !likeLoaded)}
        aria-pressed={likes.liked}
        onClick={toggleLike}
      >
        {likes.liked ? <LikeTwoTone /> : <LikeOutlined />} {userId ? likes.count : null}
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
            if (!open) void loadComments();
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
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!draft.text.trim() || busy) return;
              setBusy(true);
              try {
                const { text, reply } = draft;
                await instanceAxios.post(commentsUrl, { text, parentId: reply || null });
                setCommentCount((count) => count + 1);
                if (reply)
                  setExpanded((items) => (items.includes(reply) ? items : [...items, reply]));
                setDraft((current) => (current === draft ? { text: '', reply: '' } : current));
                await loadComments();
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
