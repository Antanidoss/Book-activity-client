// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { gql } from '@apollo/client';
import users, { setCurrentUser } from '../store/users/slice';
import common, { updateAppInitialized } from '../store/common/slice';
import { apolloClient } from '../query/apolloClient';
import { endSession, notifyOtherTabs, recheckSession } from '../session';
import { LanguageProvider } from './language';

const mocks = vi.hoisted(() => ({ current: vi.fn(), logout: vi.fn(), desktop: true }));
vi.mock('api', () => ({ userApi: { getCurrentUser: mocks.current, logout: mocks.logout } }));
vi.mock('components/navbar', () => ({ default: () => null }));
vi.mock('components/notifications', () => ({ default: () => null }));
vi.mock('commonComponents', () => ({ CustomSpin: () => <div>Loading</div> }));
vi.mock('./routes', () => ({
  appRoutes: [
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

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.logout.mockReset();
  mocks.desktop = true;
});
const user = { id: 'reader', userName: 'Reader', roles: [], avatarImage: null };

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
  expect(screen.getByText('Sign in to see your reading activity')).toBeTruthy();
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
  const navigation = screen.getByRole('navigation', { name: 'Main navigation' });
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
  expect(screen.getByText('Sign in to see your reading activity')).toBeTruthy();
  expect(screen.queryByText('Private reader')).toBeNull();
  expect(screen.getByRole('link', { name: 'Sign in' }).getAttribute('href')).toBe('/login');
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
  document.documentElement.lang = 'en';
});

it('switches the interface language from the header', () => {
  localStorage.removeItem('language');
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
  fireEvent.change(screen.getByRole('combobox', { name: 'Language' }), { target: { value: 'ru' } });
  expect((screen.getByRole('combobox', { name: 'Язык' }) as HTMLSelectElement).value).toBe('ru');
  expect(screen.getByRole('link', { name: 'Войти' })).toBeTruthy();
  expect(localStorage.getItem('language')).toBe('ru');
  localStorage.removeItem('language');
  document.documentElement.lang = 'en';
});
