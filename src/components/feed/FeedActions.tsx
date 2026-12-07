import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Button, Input } from 'antd';
import { Comment as AntComment } from '@ant-design/compatible';
import { CommentOutlined, LikeOutlined, LikeTwoTone, UserOutlined } from '@ant-design/icons';
import { instanceAxios } from 'api/instanceAxios';
import { bookNoteApi } from 'api/bookNotes';
import { bookOpinionApi } from 'api/bookOpinions';

type Item = { type: string; id: string; userId: string; bookId?: string; commentCount?: number };
type Comment = {
  id: string;
  userId: string;
  userName: string;
  parentId?: string;
  text: string;
  avatarDataBase64?: string;
};

export function FeedActions({ item, userId, ru }: { item: Item; userId?: string; ru: boolean }) {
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

  useEffect(() => {
    setCommentCount(item.commentCount ?? 0);
  }, [item.id, item.commentCount]);

  const loadComments = async () => {
    try {
      const r = await instanceAxios.get<Comment[]>(commentsUrl);
      setComments(r.data);
      setCommentCount(r.data.length);
      setError(false);
    } catch {
      setError(true);
    }
  };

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

  const renderComments = (parentId?: string): React.ReactNode =>
    comments
      .filter((c) => (c.parentId || undefined) === parentId)
      .map((c) => (
        <AntComment
          key={c.id}
          author={<Link to={`/profile?userId=${c.userId}`}>{c.userName}</Link>}
          avatar={
            <Avatar
              src={c.avatarDataBase64 ? `data:image/png;base64,${c.avatarDataBase64}` : undefined}
              icon={<UserOutlined />}
            />
          }
          content={<div style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.text}</div>}
          actions={[
            <Button
              key="reply"
              type="link"
              size="small"
              style={{ padding: 0 }}
              onClick={() => (userId ? setReply(c.id) : signIn())}
            >
              {ru ? 'Ответить' : 'Reply'}
            </Button>,
          ]}
        >
          {renderComments(c.id)}
        </AntComment>
      ));

  return (
    <div style={{ marginTop: 12 }}>
      <Button
        style={{ marginInlineEnd: 8 }}
        aria-label={
          ru ? (likes.liked ? 'Убрать лайк' : 'Нравится') : likes.liked ? 'Remove like' : 'Like'
        }
        disabled={busy || (!!userId && !likeLoaded)}
        aria-pressed={likes.liked}
        onClick={toggleLike}
      >
        {likes.liked ? <LikeTwoTone /> : <LikeOutlined />} {userId ? likes.count : null}
      </Button>
      {likeError && (
        <Button type="link" onClick={() => setLikeAttempt((n) => n + 1)}>
          {ru ? 'Повторить загрузку лайков' : 'Retry loading likes'}
        </Button>
      )}
      {item.type === 'post' && (
        <>
          <Button
            aria-label={ru ? 'Комментарии' : 'Comments'}
            aria-expanded={open}
            icon={<CommentOutlined />}
            onClick={() => {
              if (!open) void loadComments();
              setOpen(!open);
            }}
          >
            {commentCount}
          </Button>
          {open && (
            <div>
              {error && (
                <div role="alert">
                  {ru ? 'Не удалось загрузить комментарии' : 'Could not load comments'}
                </div>
              )}
              {renderComments()}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!text.trim() || busy) return;
                  setBusy(true);
                  try {
                    await instanceAxios.post(commentsUrl, { text, parentId: reply || null });
                    setCommentCount((count) => count + 1);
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
                    <Button type="link" size="small" onClick={() => setReply(undefined)}>
                      {ru ? 'Отменить' : 'Cancel'}
                    </Button>
                  </div>
                )}
                <Input.TextArea
                  aria-label={ru ? 'Комментарий' : 'Comment'}
                  value={text}
                  maxLength={2000}
                  onFocus={() => {
                    if (!userId) signIn();
                  }}
                  onChange={(e) => setText(e.target.value)}
                  style={{ display: 'block', width: '100%', marginTop: 10 }}
                />
                <Button
                  htmlType="submit"
                  disabled={busy || (!!userId && !text.trim())}
                  onClick={() => {
                    if (!userId) signIn();
                  }}
                >
                  {ru ? 'Отправить' : 'Send'}
                </Button>
              </form>
            </div>
          )}
        </>
      )}
    </div>
  );
}
