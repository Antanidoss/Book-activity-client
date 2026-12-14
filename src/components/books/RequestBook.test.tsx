// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import RequestBook from './RequestBook';

const mocks = vi.hoisted(() => ({ submit: vi.fn(), authenticated: true }));
vi.mock('api/bookRequests', () => ({ bookRequests: { submit: mocks.submit } }));
vi.mock('store', () => ({
  userSelectors: { isAuthenticated: 'authenticated' },
  useAppSelector: () => mocks.authenticated,
}));
vi.mock('common', () => ({
  ROUT_PAGE_NAME: { ALL_BOOKS: '/books', USER_LOGIN: '/login', REQUEST_BOOK: '/books/request' },
}));
window.matchMedia = vi
  .fn()
  .mockReturnValue({ matches: false, addListener: vi.fn(), removeListener: vi.fn() });

function Login() {
  return <span>{useLocation().state?.returnTo}</span>;
}

function openForm() {
  render(
    <MemoryRouter initialEntries={['/books/request']}>
      <Routes>
        <Route path="/books/request" element={<RequestBook />} />
        <Route path="/books" element={<span>Каталог</span>} />
        <Route path="/login" element={<Login />} />
      </Routes>
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  mocks.authenticated = true;
  mocks.submit.mockReset();
});

it('sends guests to login with the request form as their return address', () => {
  mocks.authenticated = false;
  openForm();
  expect(screen.getByText('/books/request')).toBeTruthy();
});

it('requires some information, keeps it after failure and permits an author-only request', async () => {
  mocks.submit.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({});
  openForm();
  const submit = screen.getByRole('button', { name: 'Отправить заявку' });
  fireEvent.click(submit);
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(mocks.submit).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Автор'), { target: { value: '  Лем  ' } });
  fireEvent.click(submit);
  await waitFor(() => expect(mocks.submit).toHaveBeenCalledWith({ author: 'Лем' }));
  expect((screen.getByLabelText('Автор') as HTMLInputElement).value).toBe('  Лем  ');
  fireEvent.click(submit);
  expect(await screen.findByText('Каталог')).toBeTruthy();
});
