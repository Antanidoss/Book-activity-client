// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import { Link, MemoryRouter, Routes, Route } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import users from 'store/users/slice';
import Login from './index';
import { userApi } from 'api';
import { SessionPending } from 'app/sessionPending';

vi.mock('api', () => ({
  userApi: {
    auth: vi.fn(),
    verifyYandexEmail: vi.fn().mockResolvedValue({}),
    registerTelegram: vi.fn(),
  },
}));
vi.mock('../ExternalLoginButtons', () => ({ default: () => null }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
});

it('finishes signing in without leaving the page the reader opened during the request', async () => {
  let finish!: () => void;
  vi.mocked(userApi.auth).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = () =>
        resolve({
          success: true,
          errorMessage: '',
          result: {
            userId: 'me',
            userName: 'Reader',
            roles: [],
            email: 'reader@example.com',
            avatarImage: null,
          },
        });
    }),
  );
  const store = configureStore({ reducer: { users } });
  const view = (pending: boolean) => (
    <Provider store={store}>
      <MemoryRouter initialEntries={['/login?returnTo=/activeBooks']}>
        <Link to="/books">Библиотека</Link>
        <SessionPending.Provider value={pending}>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/books" element={<h2>Каталог</h2>} />
            <Route path="/activeBooks" element={<h2>Мои книги</h2>} />
          </Routes>
        </SessionPending.Provider>
      </MemoryRouter>
    </Provider>
  );
  const { rerender } = render(view(true));
  fireEvent.change(screen.getByLabelText('Электронная почта'), {
    target: { value: 'reader@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Пароль'), { target: { value: 'example-password' } });
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Войти' }).disabled).toBe(true);
  rerender(view(false));
  fireEvent.click(screen.getByRole('button', { name: 'Войти' }));
  await waitFor(() => expect(userApi.auth).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole('link', { name: 'Библиотека' }));
  expect(screen.getByRole('heading').textContent).toBe('Каталог');
  await act(async () => finish());
  expect(store.getState().users.isAuthenticated).toBe(true);
  expect(screen.getByRole('heading').textContent).toBe('Каталог');
});

it('lets an existing reader leave Telegram signup without creating a profile', () => {
  const store = configureStore({ reducer: { users } });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/login?telegramSignup=0123456789abcdef0123456789abcdef']}>
        <Login />
      </MemoryRouter>
    </Provider>,
  );
  expect(screen.getByText(/Настройки.*Аккаунт/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Да, войти в свой аккаунт' }));
  expect(screen.getByLabelText('Электронная почта')).toBeTruthy();
  expect(userApi.registerTelegram).not.toHaveBeenCalled();
});

it('rejects a malformed Telegram signup link without offering account creation', () => {
  render(
    <Provider store={configureStore({ reducer: { users } })}>
      <MemoryRouter initialEntries={['/login?telegramSignup=not-a-nonce']}>
        <Login />
      </MemoryRouter>
    </Provider>,
  );
  expect(screen.getByRole('alert').textContent).toContain('Не удалось завершить вход');
  expect(screen.getByLabelText('Электронная почта')).toBeTruthy();
  expect(screen.queryByText('Нет, создать через Telegram')).toBeNull();
});

it('confirms first Yandex registration using only the pending cookie and the email code', async () => {
  render(
    <Provider store={configureStore({ reducer: { users } })}>
      <MemoryRouter initialEntries={['/login?errorCode=1014&returnTo=/books']}>
        <Login />
      </MemoryRouter>
    </Provider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Получить код' }));
  const code = await screen.findByLabelText('Код подтверждения');
  expect(userApi.verifyYandexEmail).toHaveBeenCalledWith();
  fireEvent.change(code, { target: { value: '009876' } });
  fireEvent.submit(code.closest('form')!);
  await waitFor(() => expect(userApi.verifyYandexEmail).toHaveBeenCalledWith('009876'));
});
