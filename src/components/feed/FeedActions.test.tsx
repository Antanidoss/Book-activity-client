// @vitest-environment jsdom
import { StrictMode } from 'react';
import { FeedSlotContext } from './FeedSlot';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock('api/instanceAxios', () => ({ instanceAxios: api }));
vi.mock('@ant-design/compatible', () => ({
  Comment: ({ author, content, actions, children }: any) => (
    <div>
      {author}
      {content}
      {actions}
      {children}
    </div>
  ),
}));
vi.mock('antd', () => ({
  Avatar: () => <span />,
  Card: ({ children }: any) => <div>{children}</div>,
  Space: ({ children }: any) => <div>{children}</div>,
  Typography: { Text: ({ children }: any) => <span>{children}</span> },
  Input: { TextArea: (props: any) => <textarea {...props} /> },
  Button: ({ children, htmlType, ...props }: any) => (
    <button type={htmlType} {...props}>
      {children}
    </button>
  ),
}));
import { FeedActions } from './FeedActions';

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('uses embedded likes for every feed type, including zero, and retries a failed toggle', async () => {
  api.get.mockResolvedValue({ data: { count: 99, liked: false } });
  api.post.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({});
  api.delete.mockResolvedValue({});
  const post = { type: 'post', id: 'p1', userId: 'writer', likesCount: 1, hasLike: true };
  const quote = { type: 'quote', id: 'q1', userId: 'writer', likesCount: 0, hasLike: false };
  const review = { ...post, type: 'review', id: 'r1', bookId: 'b1', likesCount: 3 };
  render(
    <MemoryRouter>
      <FeedActions item={post} userId="me" />
      <FeedActions item={quote} userId="me" />
      <FeedActions item={review} userId="me" />
    </MemoryRouter>,
  );
  expect(api.get).not.toHaveBeenCalled();
  const [unlikePost, unlikeReview] = screen.getAllByRole('button', { name: 'Убрать лайк' });
  expect(unlikePost.textContent).toContain('1');
  expect(unlikeReview.textContent).toContain('3');
  const likeQuote = screen.getByRole('button', { name: 'Нравится' });
  fireEvent.click(likeQuote);
  await waitFor(() => expect(likeQuote.hasAttribute('disabled')).toBe(false));
  expect(likeQuote.textContent).toContain('0');
  expect(likeQuote.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(likeQuote);
  await waitFor(() => expect(likeQuote.getAttribute('aria-pressed')).toBe('true'));
  expect(likeQuote.textContent).toContain('1');
  expect(api.post).toHaveBeenCalledWith('/bookNote/q1/like');
  fireEvent.click(unlikePost);
  await waitFor(() => expect(unlikePost.textContent).toContain('0'));
  expect(api.delete).toHaveBeenCalledWith('/api/feed/posts/p1/like');
  expect(api.get).not.toHaveBeenCalled();
});

it('keeps restored likes through strict mode effect replay', () => {
  const item = { type: 'post', id: 'p1', userId: 'writer', likesCount: 0, hasLike: false };
  const summary = {
    current: { item, userId: 'me', likes: { count: 1, liked: true }, commentCount: 2 },
  };
  render(
    <StrictMode>
      <MemoryRouter>
        <FeedSlotContext.Provider value={{ summary, setPinned: vi.fn() }}>
          <FeedActions item={item} userId="me" />
        </FeedSlotContext.Provider>
      </MemoryRouter>
    </StrictMode>,
  );
  expect(screen.getByRole('button', { name: 'Убрать лайк' }).textContent).toContain('1');
  expect(screen.getByRole('button', { name: 'Комментарии' }).textContent).toContain('2');
});

it('reloads a retained card if the viewer changes', async () => {
  api.get.mockResolvedValue({ data: { count: 1, liked: false } });
  const item = { type: 'post', id: 'p1', userId: 'writer', likesCount: 1, hasLike: true };
  const card = (viewer: string) => (
    <MemoryRouter>
      <FeedActions item={item} userId={viewer} />
    </MemoryRouter>
  );
  const { rerender } = render(card('me'));
  expect(screen.getByRole('button', { name: 'Убрать лайк' })).toBeTruthy();
  rerender(card('another'));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Нравится' }).textContent).toContain('1'),
  );
  expect(api.get).toHaveBeenCalledTimes(1);
  rerender(card('me'));
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
  expect(screen.getByRole('button', { name: 'Нравится' }).textContent).toContain('1');
});

it('likes a post and sends a nested reply to the selected comment', async () => {
  const comments = [{ id: 'c1', userId: 'u1', userName: 'Alice', text: 'First' }];
  api.get.mockImplementation((url: string) =>
    Promise.resolve({ data: url.endsWith('/like') ? { count: 1, liked: false } : comments }),
  );
  api.post.mockImplementation((url: string) => {
    if (url.endsWith('/comments'))
      comments.push({ id: 'c2', userId: 'me', userName: 'Me', text: 'Nested reply' });

    return Promise.resolve({});
  });
  render(
    <MemoryRouter>
      <FeedActions item={{ type: 'post', id: 'p1', userId: 'u1' }} userId="me" />
    </MemoryRouter>,
  );
  await screen.findByRole('button', { name: 'Нравится' });
  fireEvent.click(screen.getByRole('button', { name: 'Нравится' }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/feed/posts/p1/like'));
  expect(await screen.findByRole('button', { name: 'Убрать лайк' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Комментарии' }));
  await screen.findByText('First');
  fireEvent.click(screen.getByRole('button', { name: 'Ответить' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Комментарий' }), {
    target: { value: 'Nested reply' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Отправить' }));
  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith('/api/feed/posts/p1/comments', {
      text: 'Nested reply',
      parentId: 'c1',
    }),
  );
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Комментарии' }).textContent).toContain('2'),
  );
});

function Login() {
  const location = useLocation();

  return <div>Login: {location.state?.returnTo}</div>;
}

it('redirects a guest to login when liking, preserving the current page', async () => {
  render(
    <MemoryRouter initialEntries={['/feed?seen=1']}>
      <Routes>
        <Route
          path="/feed"
          element={<FeedActions item={{ type: 'post', id: 'p1', userId: 'u1' }} />}
        />
        <Route path="/login" element={<Login />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Нравится' }));
  expect(await screen.findByText('Login: /feed?seen=1')).toBeTruthy();
  expect(api.post).not.toHaveBeenCalled();
});

it('lets guests read replies and redirects when they start commenting', async () => {
  api.get.mockResolvedValue({
    data: [
      { id: 'a', userId: 'u1', userName: 'Alice', text: 'First' },
      { id: 'b', userId: 'u2', userName: 'Bob', text: 'Nested', parentId: 'a' },
    ],
  });
  render(
    <MemoryRouter initialEntries={['/post/p1']}>
      <Routes>
        <Route
          path="/post/p1"
          element={<FeedActions item={{ type: 'post', id: 'p1', userId: 'u1' }} />}
        />
        <Route path="/login" element={<Login />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Комментарии' }));
  expect(await screen.findByText('Nested')).toBeTruthy();
  fireEvent.focus(screen.getByRole('textbox', { name: 'Комментарий' }));
  expect(await screen.findByText('Login: /post/p1')).toBeTruthy();
});

it('uses the existing review reaction and allows retry after loading fails', async () => {
  api.get
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: { count: 2, liked: true } });
  api.delete.mockResolvedValue({});
  render(
    <MemoryRouter>
      <FeedActions
        item={{ type: 'review', id: 'r1', userId: 'writer', bookId: 'b1' }}
        userId="me"
      />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Повторить загрузку лайков' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Убрать лайк' }));
  await waitFor(() =>
    expect(api.delete).toHaveBeenCalledWith(
      '/bookOpinion/removeLike?bookId=b1&userIdOpinion=writer&opinionId=r1',
    ),
  );
  expect(await screen.findByRole('button', { name: 'Нравится' })).toBeTruthy();
});
it('redirects a guest who replies to an existing comment', async () => {
  api.get.mockResolvedValue({
    data: [{ id: 'a', userId: 'u1', userName: 'Alice', text: 'First' }],
  });
  render(
    <MemoryRouter initialEntries={['/post/p1']}>
      <Routes>
        <Route
          path="/post/p1"
          element={<FeedActions item={{ type: 'post', id: 'p1', userId: 'u1' }} />}
        />
        <Route path="/login" element={<Login />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Комментарии' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Ответить' }));
  expect(await screen.findByText('Login: /post/p1')).toBeTruthy();
});

it('toggles a comment like and retains the correct count', async () => {
  api.get.mockImplementation((url: string) =>
    Promise.resolve({
      data: url.endsWith('/like')
        ? { count: 0, liked: false }
        : [
            {
              id: 'c1',
              userId: 'u1',
              userName: 'Alice',
              text: 'First',
              likesCount: 2,
              hasLike: false,
            },
          ],
    }),
  );
  api.post.mockResolvedValue({});
  api.delete.mockResolvedValue({});
  render(
    <MemoryRouter>
      <FeedActions item={{ type: 'post', id: 'p1', userId: 'u1' }} userId="me" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Комментарии' }));
  const like = await screen.findByRole('button', { name: 'Лайк комментарию' });
  expect(like.textContent).toContain('2');
  fireEvent.click(like);
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/feed/posts/p1/comments/c1/like'));
  const unlike = await screen.findByRole('button', { name: 'Убрать лайк с комментария' });
  expect(unlike.textContent).toContain('3');
  fireEvent.click(unlike);
  await waitFor(() =>
    expect(api.delete).toHaveBeenCalledWith('/api/feed/posts/p1/comments/c1/like'),
  );
  expect((await screen.findByRole('button', { name: 'Лайк комментарию' })).textContent).toContain(
    '2',
  );
});

it('redirects guests who like a comment to login', async () => {
  api.get.mockResolvedValue({
    data: [{ id: 'c1', userId: 'u1', userName: 'Alice', text: 'First' }],
  });
  render(
    <MemoryRouter initialEntries={['/post/p1']}>
      <Routes>
        <Route
          path="/post/p1"
          element={<FeedActions item={{ type: 'post', id: 'p1', userId: 'u1' }} />}
        />
        <Route path="/login" element={<Login />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Комментарии' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Лайк комментарию' }));
  expect(await screen.findByText('Login: /post/p1')).toBeTruthy();
  expect(api.post).not.toHaveBeenCalled();
});

it('keeps a comment reaction unchanged when the request fails', async () => {
  api.get.mockImplementation((url: string) =>
    Promise.resolve({
      data: url.endsWith('/like')
        ? { count: 0, liked: false }
        : [
            {
              id: 'c1',
              userId: 'u1',
              userName: 'Alice',
              text: 'First',
              likesCount: 2,
              hasLike: false,
            },
          ],
    }),
  );
  api.post.mockRejectedValue(new Error('offline'));
  render(
    <MemoryRouter>
      <FeedActions item={{ type: 'post', id: 'p1', userId: 'u1' }} userId="me" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Комментарии' }));
  const like = await screen.findByRole('button', { name: 'Лайк комментарию' });
  fireEvent.click(like);
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/feed/posts/p1/comments/c1/like'));
  await waitFor(() => expect(like.hasAttribute('disabled')).toBe(false));
  expect(like.textContent).toContain('2');
  expect(like.getAttribute('aria-pressed')).toBe('false');
});

it('opens the discussion and reveals a deeply nested comment from a notification link', async () => {
  const target = '73743629-79bd-4b72-b790-9c9bdd4aa214';
  api.get.mockImplementation((url: string) =>
    Promise.resolve({
      data: url.endsWith('/like')
        ? { count: 0, liked: false }
        : [
            { id: 'c1', userId: 'u', userName: 'A', text: 'Root' },
            { id: 'c2', parentId: 'c1', userId: 'u', userName: 'A', text: 'Child' },
            { id: target, parentId: 'c2', userId: 'u', userName: 'A', text: 'Target reply' },
          ],
    }),
  );
  render(
    <MemoryRouter initialEntries={['/post/p1?comment=' + target]}>
      <FeedActions item={{ type: 'post', id: 'p1', userId: 'u' }} userId="me" />
    </MemoryRouter>,
  );
  expect(await screen.findByText('Target reply')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Комментарии' }).getAttribute('aria-expanded')).toBe(
    'true',
  );
});
