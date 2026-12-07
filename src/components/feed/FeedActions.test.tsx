// @vitest-environment jsdom
import React from 'react';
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
  vi.clearAllMocks();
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
      <FeedActions item={{ type: 'post', id: 'p1', userId: 'u1' }} userId="me" ru={false} />
    </MemoryRouter>,
  );
  await screen.findByRole('button', { name: 'Like' });
  fireEvent.click(screen.getByRole('button', { name: 'Like' }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/feed/posts/p1/like'));
  expect(await screen.findByRole('button', { name: 'Remove like' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Comments' }));
  await screen.findByText('First');
  fireEvent.click(screen.getByRole('button', { name: 'Reply' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Comment' }), {
    target: { value: 'Nested reply' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith('/api/feed/posts/p1/comments', {
      text: 'Nested reply',
      parentId: 'c1',
    }),
  );
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Comments' }).textContent).toContain('2'),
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
          element={<FeedActions item={{ type: 'post', id: 'p1', userId: 'u1' }} ru={false} />}
        />
        <Route path="/login" element={<Login />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Like' }));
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
          element={<FeedActions item={{ type: 'post', id: 'p1', userId: 'u1' }} ru={false} />}
        />
        <Route path="/login" element={<Login />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Comments' }));
  expect(await screen.findByText('Nested')).toBeTruthy();
  fireEvent.focus(screen.getByRole('textbox', { name: 'Comment' }));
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
        ru={false}
      />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Retry loading likes' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Remove like' }));
  await waitFor(() =>
    expect(api.delete).toHaveBeenCalledWith(
      '/bookOpinion/removeLike?bookId=b1&userIdOpinion=writer',
    ),
  );
  expect(await screen.findByRole('button', { name: 'Like' })).toBeTruthy();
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
          element={<FeedActions item={{ type: 'post', id: 'p1', userId: 'u1' }} ru={false} />}
        />
        <Route path="/login" element={<Login />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Comments' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Reply' }));
  expect(await screen.findByText('Login: /post/p1')).toBeTruthy();
});
