// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { userApi } from 'api';
import Registration from './index';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import users from 'store/users/slice';

vi.mock('api', () => ({
  userApi: { addUser: vi.fn(), requestRegistrationCode: vi.fn().mockResolvedValue({}) },
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('keeps the reader on the page they chose while registration was pending', async () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  let finish!: () => void;
  vi.mocked(userApi.addUser).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = () => resolve({ success: true, errorMessage: '' });
    }),
  );
  render(
    <Provider store={configureStore({ reducer: { users } })}>
      <MemoryRouter initialEntries={['/registration']}>
        <Link to="/books">Библиотека</Link>
        <Routes>
          <Route path="/registration" element={<Registration />} />
          <Route path="/books" element={<h1>Каталог</h1>} />
          <Route path="/login" element={<h1>Вход</h1>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
  fireEvent.change(screen.getByLabelText('Псевдоним'), { target: { value: 'Reader' } });
  fireEvent.change(screen.getByLabelText('Электронная почта'), {
    target: { value: 'reader@example.com' },
  });
  fireEvent.change(screen.getByLabelText('Пароль'), { target: { value: 'Example-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Получить код' }));
  const code = await screen.findByLabelText('Код подтверждения');
  expect(userApi.requestRegistrationCode).toHaveBeenCalledWith('reader@example.com');
  expect(userApi.addUser).not.toHaveBeenCalled();
  fireEvent.change(code, { target: { value: '012345' } });
  fireEvent.click(screen.getByRole('button', { name: 'Зарегистрироваться' }));
  await waitFor(() => expect(userApi.addUser).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole('link', { name: 'Библиотека' }));
  expect(screen.getByRole('heading').textContent).toBe('Каталог');
  await act(async () => finish());
  expect(screen.getByRole('heading').textContent).toBe('Каталог');
});
