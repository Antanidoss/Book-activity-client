// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ApolloProvider, gql, useQuery } from '@apollo/client';
import users, { setCurrentUser } from '../store/users/slice';
import common, { updateAppInitialized } from '../store/common/slice';
import { apolloClient } from '../query/apolloClient';
import { instanceAxios } from 'api/instanceAxios';
import { endSession, notifyOtherTabs, recheckSession } from '../session';
import { LanguageProvider } from './language';

const mocks = vi.hoisted(() => ({
  telegram: vi.fn(),
  loginTelegram: vi.fn(),
  current: vi.fn(),
  preload: vi.fn(),
  logout: vi.fn(),
  timer: vi.fn(),
  desktop: true,
}));
vi.mock('../telegram', async (load) => ({
  ...(await load<typeof import('../telegram')>()),
  getTelegram: mocks.telegram,
}));
vi.mock('api', () => ({
  userApi: {
    getCurrentUser: mocks.current,
    logout: mocks.logout,
    loginTelegram: mocks.loginTelegram,
  },
  instanceAxios: { get: mocks.timer.mockResolvedValue({ status: 204, data: '' }) },
}));
vi.mock('components/navbar', () => ({ default: () => null }));
vi.mock('components/notifications', () => ({ default: () => <div>Inbox</div> }));
vi.mock('commonComponents', () => ({ CustomSpin: () => <div>Loading</div> }));
vi.mock('./routes', () => ({
  preloadRoute: mocks.preload,
  appRoutes: [
    { path: '/registration', element: <Account /> },
    { path: '/login', element: <Account /> },
    { path: '/settings', element: <div>Private settings</div> },
    { path: '/reset-password', element: <input aria-label="Account" /> },
    { path: '/books', element: <Catalog /> },
    { path: '/books/request', element: <div>Request form</div> },
    { path: '/profile', element: <div>Reader profile</div> },
    { path: '/users', element: <div>Readers</div> },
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
    Alert: ({ message }: { message: React.ReactNode }) => <div>{message}</div>,
    Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>,
    Flex: Box,
    Card: Box,
    Typography: { Title: Box },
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
  history.replaceState(null, '');
  vi.clearAllMocks();
  mocks.logout.mockReset();
  mocks.current.mockReset();
  mocks.telegram.mockReset();
  mocks.loginTelegram.mockReset();
  mocks.desktop = true;
});
const user = { id: 'reader', userName: 'Reader', roles: [], avatarImage: null };

function Account() {
  return <input aria-label="Account" defaultValue={useLocation().state?.returnTo} />;
}

function launchTelegram(path: string, initData = 'signed-launch-data') {
  mocks.telegram.mockReturnValue({ initData });
  const store = configureStore({ reducer: { users, common } });
  render(
    <React.StrictMode>
      <Provider store={store}>
        <MemoryRouter initialEntries={[path]}>
          <AppShell />
        </MemoryRouter>
      </Provider>
    </React.StrictMode>,
  );

  return store;
}

it('exchanges Telegram data once before reading the cookie and stays signed out on logout', async () => {
  let finish!: (linked: { linked: boolean }) => void;
  mocks.loginTelegram.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  mocks.current.mockResolvedValue({ success: true, result: user });
  apolloClient.writeQuery({ query, data: { privateNote: 'previous account' } });
  const store = launchTelegram('/settings');
  expect(mocks.current).not.toHaveBeenCalled();
  expect(mocks.loginTelegram).toHaveBeenCalledWith('signed-launch-data');
  await act(async () => finish({ linked: true }));
  expect(screen.getByText('Private settings')).toBeTruthy();
  expect(apolloClient.readQuery({ query })).toBeNull();
  expect(mocks.current).toHaveBeenCalledOnce();
  await act(async () => endSession());
  expect(store.getState().users.isAuthenticated).toBe(false);
  expect(screen.queryByText('Private settings')).toBeNull();
  expect(mocks.loginTelegram).toHaveBeenCalledOnce();
  expect(JSON.stringify(localStorage)).not.toContain('signed-launch-data');
});

it.each(['same reader', 'other reader', 'expired', 'unauthorized'])(
  'restores only the original reader on Telegram reload (%s)',
  async (scenario) => {
    mocks.loginTelegram.mockResolvedValue({ linked: true });
    mocks.current.mockResolvedValue({ success: true, result: user });
    launchTelegram('/settings');
    await screen.findByText('Private settings');
    cleanup();

    if (scenario === 'other reader')
      mocks.current.mockResolvedValue({ success: true, result: { ...user, id: 'other' } });
    if (scenario === 'expired') mocks.current.mockResolvedValue({ success: true, result: null });
    if (scenario === 'unauthorized')
      mocks.current.mockRejectedValue({ isAxiosError: true, response: { status: 401 } });
    const store = launchTelegram('/settings', '');
    if (scenario === 'same reader') {
      await screen.findByText('Private settings');
      fireEvent(window, new StorageEvent('storage', { key: 'book-activity-session-changed' }));
    }

    await screen.findByText('Сеанс завершён');
    expect(store.getState().users.currentUser).toBeNull();
    expect(screen.queryByText('Private settings')).toBeNull();
    expect(mocks.loginTelegram).toHaveBeenCalledOnce();
  },
);

it('can retry a Telegram reload after a network error without signing in again', async () => {
  mocks.loginTelegram.mockResolvedValue({ linked: true });
  mocks.current.mockResolvedValue({ success: true, result: user });
  launchTelegram('/settings');
  await screen.findByText('Private settings');
  cleanup();

  mocks.current.mockRejectedValue(new Error('offline'));
  launchTelegram('/settings', '');
  await screen.findByText(/Не удалось проверить вход/);
  expect(screen.queryByText('Private settings')).toBeNull();
  cleanup();

  mocks.current.mockResolvedValue({ success: true, result: user });
  launchTelegram('/settings');
  await screen.findByText('Private settings');
  expect(mocks.loginTelegram).toHaveBeenCalledOnce();
});

it('waits for the Telegram cookie exchange before opening even a public profile', async () => {
  vi.useFakeTimers();
  try {
    let finish!: (linked: { linked: boolean }) => void;
    mocks.loginTelegram.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    launchTelegram('/profile?userId=other');
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByText('Reader profile')).toBeNull();
    await act(async () => finish({ linked: false }));
    expect(screen.queryByText('Reader profile')).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});

it('locks shared content until the Telegram reader chooses', async () => {
  mocks.loginTelegram.mockResolvedValue({
    linked: false,
    telegram: '@tg (42)',
    browserRequest: 'proof',
  });
  launchTelegram('/profile?userId=other');
  await screen.findByText('У вас уже есть аккаунт Book Activity?');
  expect(screen.queryByText('Reader profile')).toBeNull();
  expect(screen.queryByText('Inbox')).toBeNull();
  expect(mocks.current).not.toHaveBeenCalled();
  expect(mocks.loginTelegram).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'Да, войти в свой аккаунт' }));
  expect(screen.getByLabelText<HTMLInputElement>('Account').value).toBe('/profile?userId=other');
});

it('requests registration only on explicit choice and restores the requested screen', async () => {
  mocks.loginTelegram
    .mockResolvedValueOnce({ linked: false, telegram: '@tg (42)' })
    .mockResolvedValueOnce({ linked: true });
  mocks.current.mockResolvedValue({ success: true, result: { ...user, email: null } });
  launchTelegram('/profile?userId=other');
  fireEvent.click(await screen.findByRole('button', { name: 'Нет, создать через Telegram' }));
  await screen.findByText('Reader profile');
  expect(mocks.loginTelegram).toHaveBeenLastCalledWith('signed-launch-data', true);
  expect(mocks.loginTelegram).toHaveBeenCalledTimes(2);
  expect(screen.queryByText('Связать аккаунты')).toBeNull();
});

it.each([true, false])(
  'offers the signed identity after password login, confirm=%s',
  async (confirm) => {
    const post = vi.spyOn(instanceAxios, 'post').mockResolvedValue({ status: 204 });
    mocks.loginTelegram.mockResolvedValue({
      linked: false,
      telegram: '@tg (42)',
      browserRequest: 'proof',
    });
    const store = launchTelegram('/settings');
    await screen.findByText('Да, войти в свой аккаунт');
    act(() => {
      store.dispatch(setCurrentUser(user));
    });
    expect(screen.getByText('@Reader')).toBeTruthy();
    expect(screen.getByText('@tg (42)')).toBeTruthy();
    expect(post).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: confirm ? 'Связать аккаунты' : 'Отмена' }));
    await screen.findByText('Private settings');
    if (confirm)
      expect(post).toHaveBeenCalledWith('/user/telegram/link', {
        userId: user.id,
        initData: 'signed-launch-data',
      });
    else expect(post).not.toHaveBeenCalled();
  },
);

it.each(['expired', 'other reader', 'same reader', 'offline'])(
  'checks the existing Telegram session after a long pause (%s)',
  async (scenario) => {
    mocks.loginTelegram.mockResolvedValue({ linked: true });
    mocks.current.mockResolvedValue({ success: true, result: user });
    const store = launchTelegram('/settings');
    const settings = await screen.findByText('Private settings');
    if (scenario === 'expired')
      mocks.current.mockRejectedValueOnce({ isAxiosError: true, response: { status: 401 } });
    if (scenario === 'other reader')
      mocks.current.mockResolvedValueOnce({ success: true, result: { ...user, id: 'other' } });
    if (scenario === 'offline') mocks.current.mockRejectedValueOnce(new Error('offline'));
    vi.useFakeTimers();
    try {
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      fireEvent(document, new Event('visibilitychange'));
      await act(() => vi.advanceTimersByTimeAsync(35 * 60_000));
      expect(mocks.current).toHaveBeenCalledOnce();
      hidden.mockReturnValue(false);
      fireEvent(document, new Event('visibilitychange'));
      fireEvent.focus(window);
      await act(() => vi.advanceTimersByTimeAsync(1000));
      expect(mocks.current).toHaveBeenCalledTimes(2);
      expect(mocks.loginTelegram).toHaveBeenCalledOnce();
      if (scenario === 'same reader' || scenario === 'offline') {
        expect(screen.getByText('Private settings')).toBe(settings);
      } else {
        expect(store.getState().users.currentUser).toBeNull();
        expect(screen.queryByText('Private settings')).toBeNull();
        expect(screen.getByText(/заново откройте/i)).toBeTruthy();
      }
    } finally {
      vi.useRealTimers();
    }
  },
);

it('never restores a stale cookie after Telegram verification fails', async () => {
  mocks.loginTelegram.mockRejectedValue(new Error('offline'));
  mocks.current.mockResolvedValue({ success: true, result: user });
  launchTelegram('/settings');
  await screen.findByText(/Откройте мини-приложение заново/);
  expect(screen.queryByRole('link', { name: 'Создать аккаунт' })).toBeNull();
  expect(mocks.current).not.toHaveBeenCalled();
  expect(screen.queryByText('Private settings')).toBeNull();
});

it('drops the Mini App session when another tab switches accounts', async () => {
  mocks.loginTelegram.mockResolvedValue({ linked: true });
  mocks.current.mockResolvedValueOnce({ success: true, result: user });
  const store = launchTelegram('/settings');
  await screen.findByText('Private settings');
  mocks.current.mockResolvedValue({ success: true, result: { ...user, id: 'another' } });
  await act(async () => {
    window.dispatchEvent(new StorageEvent('storage', { key: 'book-activity-session-changed' }));
  });
  expect(store.getState().users.currentUser).toBeNull();
  expect(mocks.loginTelegram).toHaveBeenCalledOnce();
  expect(mocks.current).toHaveBeenCalledOnce();
});

it('does not reuse a late Telegram login after the session ends', async () => {
  let finish!: (linked: { linked: boolean }) => void;
  mocks.loginTelegram.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  mocks.current.mockResolvedValue({ success: true, result: user });
  const store = launchTelegram('/settings');
  await act(async () => endSession());
  await act(async () => finish({ linked: true }));
  expect(store.getState().common.appInitialized).toBe(true);
  expect(store.getState().users.isAuthenticated).toBe(false);
  expect(mocks.current).not.toHaveBeenCalled();
});

function Catalog() {
  const { data } = useQuery(query);

  return (
    <>
      <input aria-label="Catalog search" />
      <h2>{data?.privateNote ?? 'Catalog'}</h2>
    </>
  );
}

function startSession(path: string) {
  const store = configureStore({ reducer: { users, common } });
  let resolve!: (value: object) => void;
  mocks.current.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    }),
  );
  render(
    <Provider store={store}>
      <ApolloProvider client={apolloClient}>
        <MemoryRouter initialEntries={[path]}>
          <AppShell />
        </MemoryRouter>
      </ApolloProvider>
    </Provider>,
  );

  return { store, resolve };
}

it.each(['/login', '/registration', '/reset-password'])(
  'allows typing on %s during the session check and preserves input for guests',
  async (path) => {
    const { resolve } = startSession(path);
    const form = screen.getByLabelText<HTMLInputElement>('Account');
    form.value = 'draft';
    await act(async () => resolve({ success: true, result: null }));
    expect(screen.getByLabelText<HTMLInputElement>('Account').value).toBe('draft');
    expect(screen.queryByText('Inbox')).toBeNull();
    expect(mocks.timer).not.toHaveBeenCalled();
  },
);

it('keeps the password reset token in the mounted form when restoring a reader', async () => {
  const { resolve } = startSession('/reset-password');
  const form = screen.getByLabelText('Account');
  await act(async () => resolve({ success: true, result: user }));
  expect(screen.getByLabelText('Account')).toBe(form);
  await vi.waitFor(() => expect(mocks.timer).toHaveBeenCalledWith('/api/reader/timer'));
});

it.each(['/activeBooks', '/reader/book-id', '/books/request', '/profile'])(
  'waits before showing account-dependent content or guest redirects on %s',
  (path) => {
    vi.useFakeTimers();
    try {
      startSession(path);
      act(() => vi.advanceTimersByTime(1000));
      expect(screen.getByText('Loading')).toBeTruthy();
      expect(screen.queryByText(/Private|Reader profile|Request form|Войдите/)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  },
);

it('waits for the viewer before restoring a saved reader search', async () => {
  const before = history.state;
  history.replaceState({ readers: { viewer: user.id, search: 'draft' } }, '');
  vi.useFakeTimers();
  try {
    const { resolve } = startSession('/users');
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByText('Readers')).toBeNull();
    await act(async () => resolve({ success: true, result: user }));
    expect(screen.getByText('Readers')).toBeTruthy();
  } finally {
    vi.useRealTimers();
    history.replaceState(before, '');
  }
});

it('starts a new timer session when the viewer changes without logging out', async () => {
  const { resolve, store } = startSession('/activeBooks');
  await act(async () => resolve({ success: true, result: user }));
  expect(mocks.timer).toHaveBeenCalledTimes(1);
  await act(async () => {
    store.dispatch(setCurrentUser({ ...user, id: 'another' }));
  });
  expect(mocks.timer).toHaveBeenCalledTimes(2);
});

it('can load another reader’s public profile while checking the cookie', async () => {
  const { resolve } = startSession('/profile?userId=other');
  await screen.findByText('Reader profile');
  const { instanceAxios } = await import('../api/instanceAxios');
  const url = 'https://example.test/api/feed/posts/other';
  syncZone.mockResolvedValueOnce(Response.json([]));
  await instanceAxios.get(url);
  expect(syncZone.mock.calls[0][0]).toMatchObject({ credentials: 'omit', url });
  await act(async () => resolve({ success: true, result: user }));
  await screen.findByText('Inbox');
  const response = await instanceAxios.get(url, {
    adapter: async (config) => ({ config, status: 200, statusText: 'OK', headers: {}, data: [] }),
  });
  expect(response.config.withCredentials).toBe(true);
});

it('skips the anonymous catalog request when the cookie quickly restores a reader', async () => {
  syncZone.mockImplementation(async (_url, options) =>
    options.method === 'PUT'
      ? { ok: true }
      : Response.json({ data: { privateNote: 'Reader picks' } }),
  );
  const { resolve } = startSession('/books');
  await act(async () => resolve({ success: true, result: user }));
  await screen.findByText('Reader picks');
  expect(syncZone).not.toHaveBeenCalledWith(
    expect.anything(),
    expect.objectContaining({ credentials: 'omit' }),
  );
  await act(async () => {
    await apolloClient.clearStore();
  });
});

it('isolates anonymous catalog requests from the reader cache and ignores late guest failures', async () => {
  let finishGuest!: (response: Response) => void;
  syncZone.mockImplementation((_url, options) => {
    if (options.method === 'PUT') return Promise.resolve({ ok: true });
    if (options.credentials === 'omit')
      return new Promise((resolve) => {
        finishGuest = resolve;
      });

    return Promise.resolve(Response.json({ data: { privateNote: 'Reader picks' } }));
  });
  apolloClient.writeQuery({ query, data: { privateNote: 'Private data' } });
  const { resolve, store } = startSession('/books');
  await screen.findByText('Catalog');
  const search = screen.getByLabelText<HTMLInputElement>('Catalog search');
  search.focus();
  search.value = 'draft';
  await vi.waitFor(() => expect(finishGuest).toBeDefined());
  expect(screen.queryByText('Private data')).toBeNull();
  expect(screen.queryByText('Inbox')).toBeNull();
  expect(mocks.timer).not.toHaveBeenCalled();
  await apolloClient.clearStore();
  await act(async () => resolve({ success: true, result: user }));
  await screen.findByText('Reader picks');
  await screen.findByText('Inbox');
  expect(document.activeElement).toBe(search);
  expect(screen.getByLabelText<HTMLInputElement>('Catalog search').value).toBe('draft');
  expect(mocks.timer).toHaveBeenCalledWith('/api/reader/timer');
  await act(async () => finishGuest(new Response('', { status: 401 })));
  expect(store.getState().users.currentUser?.id).toBe('reader');
  expect(screen.getByText('Reader picks')).toBeTruthy();
  await act(async () => endSession());
  expect(screen.queryByText('Reader picks')).toBeNull();
});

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
  await screen.findByText('Private reader');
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

it('does not trust an unverified user present before the session lookup', async () => {
  const store = configureStore({ reducer: { users, common } });
  store.dispatch(setCurrentUser(user));
  mocks.current.mockResolvedValueOnce({ success: true, result: null });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/activeBooks']}>
        <AppShell />
      </MemoryRouter>
    </Provider>,
  );
  await screen.findByText('Войдите, чтобы посмотреть свою читательскую активность');
  expect(screen.queryByText('Private activity')).toBeNull();
  expect(mocks.timer).not.toHaveBeenCalled();
});

it('keeps the newer session check pending if a previous lookup returns an admin', async () => {
  const { resolve, store } = startSession('/activeBooks');
  let latest!: (value: object) => void;
  mocks.current.mockReturnValueOnce(
    new Promise((done) => {
      latest = done;
    }),
  );
  await act(async () => {
    recheckSession();
    resolve({ success: true, result: { ...user, roles: ['Admin'] } });
  });
  expect(store.getState().common.appInitialized).toBe(false);
  expect(screen.queryByText('Private activity')).toBeNull();
  expect(mocks.logout).not.toHaveBeenCalled();
  await act(async () => latest({ success: true, result: user }));
  await screen.findByText('Private activity');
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
      <ApolloProvider client={apolloClient}>
        <MemoryRouter initialEntries={['/books']}>
          <AppShell />
        </MemoryRouter>
      </ApolloProvider>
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
  await screen.findByText('Private activity');
  expect(store.getState().common.appInitialized).toBe(true);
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

it('renders the reader without the application navigation and header', async () => {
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
  await screen.findByText('Private reader');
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
