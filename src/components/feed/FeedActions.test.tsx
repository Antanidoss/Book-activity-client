// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock('api/instanceAxios', () => ({ instanceAxios: api }));
vi.mock('antd', () => ({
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
  api.post.mockResolvedValue({});
  render(
    <MemoryRouter>
      <FeedActions item={{ type: 'post', id: 'p1', userId: 'u1' }} userId="me" ru={false} />
    </MemoryRouter>,
  );
  await screen.findByRole('button', { name: '♡ 1 Like' });
  fireEvent.click(screen.getByRole('button', { name: '♡ 1 Like' }));
  await waitFor(() => expect(api.post).toHaveBeenCalledWith('/api/feed/posts/p1/like'));
  expect(await screen.findByRole('button', { name: '♥ 2 Like' })).toBeTruthy();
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
});

it('offers guests sign-in and shows nested public comments', async () => {
  api.get.mockResolvedValue({
    data: [
      { id: 'a', userId: 'u1', userName: 'Alice', text: 'First' },
      { id: 'b', userId: 'u2', userName: 'Bob', text: 'Reply', parentId: 'a' },
    ],
  });
  render(
    <MemoryRouter>
      <FeedActions item={{ type: 'post', id: 'p1', userId: 'u1' }} ru={false} />
    </MemoryRouter>,
  );
  expect(screen.getByText('Sign in to like')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Comments' }));
  expect(await screen.findByText('Reply')).toBeTruthy();
  expect(screen.getByText('Sign in to comment')).toBeTruthy();
  expect(screen.queryByRole('textbox', { name: 'Comment' })).toBeNull();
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
  fireEvent.click(await screen.findByRole('button', { name: '♥ 2 Like' }));
  await waitFor(() =>
    expect(api.delete).toHaveBeenCalledWith(
      '/bookOpinion/removeLike?bookId=b1&userIdOpinion=writer',
    ),
  );
  expect(await screen.findByRole('button', { name: '♡ 1 Like' })).toBeTruthy();
});
