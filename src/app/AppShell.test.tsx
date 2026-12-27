// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { gql } from '@apollo/client';
import users, { setCurrentUser } from '../store/users/slice';
import common, { updateAppInitialized } from '../store/common/slice';
import { apolloClient } from '../query/apolloClient';
import { endSession, notifyOtherTabs, recheckSession } from '../session';
import { LanguageProvider } from './language';

const mocks = vi.hoisted(() => ({
  current: vi.fn(),
  preload: vi.fn(),
  logout: vi.fn(),
  desktop: true,
}));
vi.mock('api', () => ({
  userApi: { getCurrentUser: mocks.current, logout: mocks.logout },
  instanceAxios: { get: async () => ({ status: 204, data: '' }) },
}));
vi.mock('components/navbar', () => ({ default: () => null }));
vi.mock('components/notifications', () => ({ default: () => null }));
vi.mock('commonComponents', () => ({ CustomSpin: () => <div>Loading</div> }));
vi.mock('./routes', () => ({
  preloadRoute: mocks.preload,
  appRoutes: [
    { path: '/registration', element: <input aria-label="Account" /> },
    { path: '/login', element: <input aria-label="Account" /> },
    { path: '/activeBooks', element: <div>Private activity</div> },
    { path: '/reader/:activeBookId', element: <div>Private reader</div> },
  ],
}));
vi.mock('antd', () => {
  const Box = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  const Select = ({ options, onChange, value, ...props }: any) => (
    <select
      aria-label={props['aria-label']}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {options.map((option: any) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );

  return {
    Button: Box,
    Drawer: Box,
    Select,
    Grid: { useBreakpoint: () => ({ lg: mocks.desktop }) },
    Layout: Object.assign(Box, { Sider: Box, Header: Box, Content: Box }),
    message: { error: vi.fn() },
  };
});
import { AppShell } from './AppShell';

const syncZone = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', syncZone.mockResolvedValue({ ok: true }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  cleanup();
  vi.clearAllMocks();
  mocks.logout.mockReset();
  mocks.desktop = true;
});
const user = { id: 'reader', userName: 'Reader', roles: [], avatarImage: null };

it('syncs the device zone on login outside the diary, retries failures and detects changes on focus', async () => {
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(updateAppInitialized(true));
  const options = Intl.DateTimeFormat().resolvedOptions();
  const zone = vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions');
  zone.mockReturnValue({ ...options, timeZone: 'Europe/Minsk' });
  syncZone.mockRejectedValueOnce(new Error('offline'));
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/reader/book-id']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  expect(syncZone).not.toHaveBeenCalled();
  await act(async () => {
    store.dispatch(setCurrentUser(user));
  });
  expect(screen.getByText('Private reader')).toBeTruthy();
  expect(syncZone).toHaveBeenCalledWith(
    expect.stringMatching(/\/api\/diary\/time-zone$/),
    expect.objectContaining({ method: 'PUT', credentials: 'include', body: '"Europe/Minsk"' }),
  );
  const focus = () =>
    act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
  await focus();
  await focus();
  expect(syncZone).toHaveBeenCalledTimes(2);
  zone.mockReturnValue({ ...options, timeZone: 'UTC' });
  await focus();
  expect(syncZone).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.objectContaining({ body: '"UTC"' }),
  );
  act(() => endSession());
  zone.mockReturnValue({ ...options, timeZone: 'Europe/Minsk' });
  await focus();
  expect(syncZone).toHaveBeenCalledTimes(3);
});

it('automatically signs an administrator out and shows the guest view', async () => {
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(setCurrentUser({ ...user, roles: ['Admin'] }));
  store.dispatch(updateAppInitialized(true));
  mocks.logout.mockImplementation(async () => {
    endSession();

    return true;
  });
  render(
    <React.StrictMode>
      <Provider store={store}>
        <MemoryRouter initialEntries={['/activeBooks']}>
          <AppShell />
        </MemoryRouter>
      </Provider>
    </React.StrictMode>,
  );
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByText('Private activity')).toBeNull();
  await vi.waitFor(() => expect(store.getState().users.isAuthenticated).toBe(false));
  expect(mocks.logout).toHaveBeenCalledOnce();
  expect(syncZone).not.toHaveBeenCalled();
  expect(screen.getByText('Войдите, чтобы посмотреть свою читательскую активность')).toBeTruthy();
});

it('keeps administrator content blocked when automatic logout fails', async () => {
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(setCurrentUser({ ...user, roles: ['Admin'] }));
  store.dispatch(updateAppInitialized(true));
  mocks.logout.mockRejectedValue(new Error('offline'));
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/activeBooks']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  await vi.waitFor(() => expect(mocks.logout).toHaveBeenCalledOnce());
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByText('Private activity')).toBeNull();
});

it('starts the session request before loading route code and keeps private data gated', async () => {
  const store = configureStore({ reducer: { users, common } });
  mocks.current.mockReturnValueOnce(new Promise(() => {}));
  mocks.preload.mockRejectedValueOnce(new Error('offline'));
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/reader/book-id']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  expect(mocks.current).toHaveBeenCalledBefore(mocks.preload);
  expect(mocks.preload).toHaveBeenCalledWith('/reader/book-id');
  expect(screen.queryByText('Private reader')).toBeNull();
});

it('signs out an administrator returned during session initialization', async () => {
  const store = configureStore({ reducer: { users, common } });
  mocks.current.mockResolvedValue({ success: true, result: { ...user, roles: ['Admin'] } });
  mocks.logout.mockImplementation(async () => {
    endSession();

    return true;
  });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/activeBooks']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  await vi.waitFor(() => expect(mocks.logout).toHaveBeenCalledOnce());
  await vi.waitFor(() => expect(store.getState().users.isAuthenticated).toBe(false));
  expect(screen.queryByRole('alert')).toBeNull();
});
const query = gql`
  query CachedPrivate {
    privateNote
  }
`;

it.each(['/registration', '/login'])('keeps %s mounted until the sign-in redirect', (path) => {
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(updateAppInitialized(true));
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  const form = screen.getByLabelText('Account');
  act(() => {
    store.dispatch(setCurrentUser(user));
  });
  expect(screen.getByLabelText('Account')).toBe(form);
});

it('offers main navigation links on mobile screens', () => {
  mocks.desktop = false;
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(updateAppInitialized(true));
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/books']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  const navigation = screen.getByRole('navigation', { name: 'Основная навигация' });
  expect(navigation.querySelector('a[href="/books"]')).toBeTruthy();
  expect(navigation.querySelector('a[href="/activeBooks"]')).toBeTruthy();
  expect(navigation.querySelector('a[href="/feed"]')).toBeTruthy();
});

it('rechecks the current cookie after a stale logout and replaces the old user', async () => {
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(setCurrentUser(user));
  store.dispatch(updateAppInitialized(true));
  const newer = { ...user, id: 'new-reader', userName: 'New reader' };
  mocks.current.mockResolvedValue({ success: true, result: newer });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/activeBooks']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  await act(async () => {
    recheckSession();
  });
  await vi.waitFor(() => expect(store.getState().users.currentUser?.id).toBe('new-reader'));
});

it('clears the current user when the cookie was revoked by a stale logout', async () => {
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(setCurrentUser(user));
  store.dispatch(updateAppInitialized(true));
  mocks.current.mockResolvedValue({ success: false, result: null });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/activeBooks']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  await act(async () => {
    recheckSession();
  });
  await vi.waitFor(() => expect(store.getState().users.isAuthenticated).toBe(false));
});

it('clears user state and cached private data when the session ends', async () => {
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(setCurrentUser(user));
  store.dispatch(updateAppInitialized(true));
  apolloClient.writeQuery({ query, data: { privateNote: 'secret' } });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/activeBooks']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  await act(async () => {
    endSession();
  });
  expect(store.getState().users.isAuthenticated).toBe(false);
  expect(apolloClient.readQuery({ query })).toBeNull();
});

it('does not restore an old in-flight session after logout', async () => {
  const store = configureStore({ reducer: { users, common } });
  let resolve!: (value: object) => void;
  mocks.current.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    }),
  );
  mocks.current.mockResolvedValue({ success: false, result: null });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/activeBooks']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  await act(async () => {
    endSession();
  });
  await act(async () => {
    resolve({ success: true, result: user });
  });
  expect(store.getState().users.isAuthenticated).toBe(false);
});

it('does not clear a new login when an old session lookup fails', async () => {
  const store = configureStore({ reducer: { users, common } });
  let resolve!: (value: object) => void;
  mocks.current.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    }),
  );
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/activeBooks']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  await act(async () => {
    notifyOtherTabs();
    store.dispatch(setCurrentUser(user));
  });
  await act(async () => {
    resolve({ success: false, result: null });
  });
  expect(store.getState().users.isAuthenticated).toBe(true);
});

it('ignores a stale 401 after another tab changes the session', async () => {
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(setCurrentUser(user));
  store.dispatch(updateAppInitialized(true));
  mocks.current.mockResolvedValue({ success: true, result: user });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/activeBooks']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  const { instanceAxios } = await import('../api/instanceAxios');
  let fail!: () => void;
  const old = instanceAxios
    .get('/private', {
      adapter: (config) =>
        new Promise((_, reject) => {
          fail = () => reject({ config, response: { status: 401 } });
        }),
    })
    .catch(() => {});
  await vi.waitFor(() => expect(fail).toBeDefined());
  await act(async () => {
    window.dispatchEvent(
      new StorageEvent('storage', { key: 'book-activity-session-changed', newValue: 'changed' }),
    );
  });
  await act(async () => {
    fail();
    await old;
  });
  expect(store.getState().users.isAuthenticated).toBe(true);
});

it('requires sign in for the reader and preserves the return path', () => {
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(updateAppInitialized(true));
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/reader/book-id']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  expect(screen.getByText('Войдите, чтобы посмотреть свою читательскую активность')).toBeTruthy();
  expect(screen.queryByText('Private reader')).toBeNull();
  expect(screen.getByRole('link', { name: 'Войти' }).getAttribute('href')).toBe('/login');
});

it('renders the reader without the application navigation and header', () => {
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(setCurrentUser(user));
  store.dispatch(updateAppInitialized(true));
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/reader/book-id']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  expect(screen.getByText('Private reader')).toBeTruthy();
  expect(screen.queryByText('Book Activity')).toBeNull();
});

it('offers the guest sign-in link in Russian', () => {
  localStorage.setItem('language', 'ru');
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(updateAppInitialized(true));
  render(
    <LanguageProvider>
      <Provider store={store}>
        <MemoryRouter initialEntries={['/reader/book-id']}>
          <AppShell />
        </MemoryRouter>
      </Provider>
    </LanguageProvider>,
  );
  expect(screen.getByRole('link', { name: 'Войти' }).getAttribute('href')).toBe('/login');
  localStorage.removeItem('language');
  document.documentElement.lang = 'ru';
});

it('does not offer a language selector with a saved English preference', () => {
  localStorage.setItem('language', 'en');
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(updateAppInitialized(true));
  render(
    <LanguageProvider>
      <Provider store={store}>
        <MemoryRouter initialEntries={['/activeBooks']}>
          <AppShell />
        </MemoryRouter>
      </Provider>
    </LanguageProvider>,
  );
  expect(screen.queryByRole('combobox', { name: /language|язык/i })).toBeNull();
  expect(screen.getByRole('link', { name: 'Войти' })).toBeTruthy();
});
