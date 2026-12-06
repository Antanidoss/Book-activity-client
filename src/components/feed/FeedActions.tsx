import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from 'antd';
import { instanceAxios } from 'api/instanceAxios';
import { bookNoteApi } from 'api/bookNotes';
import { bookOpinionApi } from 'api/bookOpinions';

type Item = { type: string; id: string; userId: string; bookId?: string };
type Comment = { id: string; userId: string; userName: string; parentId?: string; text: string };

export function FeedActions({ item, userId, ru }: { item: Item; userId?: string; ru: boolean }) {
  const [likes, setLikes] = useState({ count: 0, liked: false });
  const [busy, setBusy] = useState(false);
  const [likeLoaded, setLikeLoaded] = useState(false);
  const [likeError, setLikeError] = useState(false);
  const [likeAttempt, setLikeAttempt] = useState(0);
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [reply, setReply] = useState<string | undefined>();
  const [text, setText] = useState('');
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

  const loadComments = async () => {
    try {
      const r = await instanceAxios.get<Comment[]>(commentsUrl);
      setComments(r.data);
      setError(false);
    } catch {
      setError(true);
    }
  };

  const toggleLike = async () => {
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
        if (likes.liked) await bookOpinionApi.removeLike(item.bookId, item.userId);
        else await bookOpinionApi.addLike(item.bookId, item.userId);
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

  const renderComments = (parentId?: string, depth = 0): React.ReactNode =>
    comments
      .filter((c) => (c.parentId || undefined) === parentId)
      .map((c) => (
        <div
          key={c.id}
          style={{
            marginLeft: depth ? 16 : 0,
            borderLeft: '2px solid #eee',
            paddingLeft: 10,
            marginTop: 10,
            overflowWrap: 'anywhere',
          }}
        >
          <Link to={`/profile?userId=${c.userId}`}>{c.userName}</Link>
          <div style={{ whiteSpace: 'pre-wrap' }}>{c.text}</div>
          {userId && (
            <button type="button" onClick={() => setReply(c.id)}>
              {ru ? 'Ответить' : 'Reply'}
            </button>
          )}
          {renderComments(c.id, Math.min(depth + 1, 1))}
        </div>
      ));

  return (
    <div style={{ marginTop: 12 }}>
      {userId ? (
        <Button disabled={busy || !likeLoaded} aria-pressed={likes.liked} onClick={toggleLike}>
          {likes.liked ? '♥' : '♡'} {likes.count} {ru ? 'Нравится' : 'Like'}
        </Button>
      ) : (
        <Link to="/login">{ru ? 'Войдите, чтобы поставить лайк' : 'Sign in to like'}</Link>
      )}
      {likeError && (
        <button type="button" onClick={() => setLikeAttempt((n) => n + 1)}>
          {ru ? 'Повторить загрузку лайков' : 'Retry loading likes'}
        </button>
      )}
      {item.type === 'post' && (
        <>
          <Button
            onClick={() => {
              if (!open) void loadComments();
              setOpen(!open);
            }}
          >
            {ru ? 'Комментарии' : 'Comments'}
          </Button>
          {open && (
            <div>
              {error && (
                <div role="alert">
                  {ru ? 'Не удалось загрузить комментарии' : 'Could not load comments'}
                </div>
              )}
              {renderComments()}
              {userId ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!text.trim() || busy) return;
                    setBusy(true);
                    try {
                      await instanceAxios.post(commentsUrl, { text, parentId: reply || null });
                      setText('');
                      setReply(undefined);
                      await loadComments();
                    } catch {
                      /* API reports the error. */
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {reply && (
                    <div>
                      {ru ? 'Ответ на комментарий' : 'Replying to comment'}{' '}
                      <button type="button" onClick={() => setReply(undefined)}>
                        {ru ? 'Отменить' : 'Cancel'}
                      </button>
                    </div>
                  )}
                  <textarea
                    aria-label={ru ? 'Комментарий' : 'Comment'}
                    value={text}
                    maxLength={2000}
                    onChange={(e) => setText(e.target.value)}
                    style={{ display: 'block', width: '100%', marginTop: 10 }}
                  />
                  <Button htmlType="submit" disabled={busy || !text.trim()}>
                    {ru ? 'Отправить' : 'Send'}
                  </Button>
                </form>
              ) : (
                <Link to="/login">
                  {ru ? 'Войдите, чтобы комментировать' : 'Sign in to comment'}
                </Link>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
