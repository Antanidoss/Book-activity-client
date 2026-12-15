// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('antd', () => ({
  Button: ({ children, onClick, loading }: any) => (
    <button disabled={loading} onClick={onClick}>
      {children}
    </button>
  ),
  message: { success: vi.fn(), error: vi.fn() },
}));
vi.mock('app/useLoginRedirect', () => ({ useLoginRedirect: () => vi.fn() }));
vi.mock('store', () => ({
  userSelectors: { isAuthenticated: 'auth' },
  useAppSelector: () => true,
}));
vi.mock('common', () => ({ ROUT_PAGE_NAME: { USER_LOGIN: '/login' } }));
import { SubUnsubButton } from './SubUnsubButton';

afterEach(cleanup);
it('allows retry after a subscription request fails', async () => {
  const subscribe = vi.fn().mockRejectedValueOnce(new Error('offline'));
  render(
    <SubUnsubButton
      userId="user"
      isSubscription={false}
      subscribeToUser={subscribe}
      unsubscribeUser={vi.fn()}
    />,
  );
  fireEvent.click(screen.getByText('Подписаться'));
  await vi.waitFor(() =>
    expect((screen.getByText('Подписаться') as HTMLButtonElement).disabled).toBe(false),
  );
});
