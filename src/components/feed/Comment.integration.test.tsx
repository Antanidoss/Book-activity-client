// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock('api/instanceAxios', () => ({ instanceAxios: api }));
import { FeedActions } from './FeedActions';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

it('renders nested comments using Ant Design Comment', async () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  api.get.mockResolvedValue({
    data: [
      { id: 'a', userId: 'u1', userName: 'Alice', text: 'First', avatarDataBase64: 'AQID' },
      { id: 'b', userId: 'u2', userName: 'Bob', text: 'Nested', parentId: 'a' },
    ],
  });
  render(
    <MemoryRouter>
      <FeedActions item={{ type: 'post', id: 'p1', userId: 'u1', commentCount: 2 }} ru={false} />
    </MemoryRouter>,
  );
  expect(screen.getByRole('button', { name: 'Comments' }).textContent).toContain('2');
  expect(screen.queryByText('First')).toBeNull();
  expect(api.get).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Comments' }));
  const nested = await screen.findByText('Nested');
  expect(nested.closest('.ant-comment-nested')).toBeTruthy();
  expect(document.querySelector('.ant-comment-avatar img')?.getAttribute('src')).toBe(
    'data:image/png;base64,AQID',
  );
  expect(screen.getByRole('link', { name: 'Alice' }).getAttribute('href')).toBe(
    '/profile?userId=u1',
  );
});
