// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  loaded: false,
  current: vi.fn(),
  auth: vi.fn(),
  logout: vi.fn(),
}));
vi.mock('api', () => ({
  userApi: { getCurrentUser: mocks.current, auth: mocks.auth, logout: mocks.logout },
}));
vi.mock('components/administration', () => {
  mocks.loaded = true;

  return { default: () => <div>Catalog administration</div> };
});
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

it('loads the administration module only after role verification', async () => {
  mocks.current.mockResolvedValue({ success: true, result: null });
  render(<AdminApp />);
  expect(await screen.findByLabelText('Электронная почта')).toBeTruthy();
  expect(mocks.loaded).toBe(false);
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
  expect(await screen.findByRole('button', { name: 'Войти' })).toBeTruthy();
  expect(screen.queryByText('Catalog administration')).toBeNull();
});

it('rejects a reader session and offers a sign out', async () => {
  mocks.current.mockResolvedValue({ success: true, result: { roles: [] } });
  mocks.logout.mockResolvedValue(true);
  render(<AdminApp />);
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(screen.queryByText('Catalog administration')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /выйти/i }));
  await waitFor(() => expect(mocks.logout).toHaveBeenCalledOnce());
});

it('opens the catalog after an administrator signs in', async () => {
  mocks.current.mockRejectedValue({ response: { status: 401 } });
  mocks.auth.mockResolvedValue({
    success: true,
    result: { userId: 'admin', userName: 'Admin', avatarImage: null, roles: ['Admin'] },
  });
  render(<AdminApp />);
  fireEvent.change(await screen.findByLabelText('Электронная почта'), {
    target: { value: 'admin@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Пароль'), { target: { value: 'password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Войти' }));
  expect(await screen.findByText('Catalog administration')).toBeTruthy();
  expect(mocks.auth).toHaveBeenCalledWith('admin@example.com', 'password', true);
});

it('keeps the admin interface Russian without a language selector', async () => {
  localStorage.setItem('language', 'en');
  mocks.current.mockRejectedValue({ response: { status: 401 } });
  render(<AdminApp />);
  expect(await screen.findByLabelText('Электронная почта')).toBeTruthy();
  expect(screen.queryByRole('combobox', { name: /язык|language/i })).toBeNull();
  localStorage.removeItem('language');
});
