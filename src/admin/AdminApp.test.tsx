// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ current: vi.fn(), auth: vi.fn(), logout: vi.fn() }));
vi.mock('api', () => ({
  userApi: { getCurrentUser: mocks.current, auth: mocks.auth, logout: mocks.logout },
}));
vi.mock('components/administration', () => ({ default: () => <div>Catalog administration</div> }));
import AdminApp from './AdminApp';
import { SESSION_ENDED } from '../session';

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: () => ({ matches: false, addListener: () => {}, removeListener: () => {} }),
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('allows an existing admin session', async () => {
  mocks.current.mockResolvedValue({ success: true, result: { roles: ['Admin'] } });
  render(<AdminApp />);
  expect(await screen.findByText('Catalog administration')).toBeTruthy();
});

it('closes the administration screen when the session ends', async () => {
  mocks.current.mockResolvedValue({ success: true, result: { roles: ['Admin'] } });
  render(<AdminApp />);
  expect(await screen.findByText('Catalog administration')).toBeTruthy();
  fireEvent(window, new Event(SESSION_ENDED));
  expect(await screen.findByRole('button', { name: 'Sign in' })).toBeTruthy();
  expect(screen.queryByText('Catalog administration')).toBeNull();
});

it('rejects a reader session and offers a sign out', async () => {
  mocks.current.mockResolvedValue({ success: true, result: { roles: [] } });
  mocks.logout.mockResolvedValue(true);
  render(<AdminApp />);
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.queryByText('Catalog administration')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
  await waitFor(() => expect(mocks.logout).toHaveBeenCalledOnce());
});

it('opens the catalog after an administrator signs in', async () => {
  mocks.current.mockRejectedValue({ response: { status: 401 } });
  mocks.auth.mockResolvedValue({
    success: true,
    result: { userId: 'admin', userName: 'Admin', avatarImage: null, roles: ['Admin'] },
  });
  render(<AdminApp />);
  fireEvent.change(await screen.findByLabelText('Email'), {
    target: { value: 'admin@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  expect(await screen.findByText('Catalog administration')).toBeTruthy();
  expect(mocks.auth).toHaveBeenCalledWith('admin@example.com', 'password', true);
});
