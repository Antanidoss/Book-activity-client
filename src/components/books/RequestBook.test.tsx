// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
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

it('leaves the catalog open when a submission finishes after Back', async () => {
  let complete!: () => void;
  mocks.submit.mockImplementation(
    () =>
      new Promise<void>((resolve) => {
        complete = resolve;
      }),
  );

  function Back() {
    const navigate = useNavigate();

    return <button onClick={() => navigate(-1)}>Назад</button>;
  }

  render(
    <MemoryRouter
      initialEntries={['/', '/books', { pathname: '/books/request', state: { fromLibrary: true } }]}
    >
      <Back />
      <Routes>
        <Route path="/" element={<span>Начало</span>} />
        <Route path="/books" element={<span>Каталог</span>} />
        <Route path="/books/request" element={<RequestBook />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.change(screen.getByLabelText('Название'), { target: { value: 'Солярис' } });
  fireEvent.click(screen.getByRole('button', { name: 'Отправить заявку' }));
  await waitFor(() => expect(mocks.submit).toHaveBeenCalledOnce());
  fireEvent.click(screen.getByText('Назад'));
  expect(await screen.findByText('Каталог')).toBeTruthy();
  await act(async () => {
    complete();
  });
  expect(screen.getByText('Каталог')).toBeTruthy();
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

it('locks submitted details until the book request completes and allows editing after failure', async () => {
  let reject!: (reason: Error) => void;
  mocks.submit.mockImplementation(
    () =>
      new Promise<void>((_, rejectRequest) => {
        reject = rejectRequest;
      }),
  );
  openForm();
  const title = screen.getByLabelText<HTMLInputElement>('Название');
  fireEvent.change(title, { target: { value: 'Солярис' } });
  fireEvent.click(screen.getByRole('button', { name: 'Отправить заявку' }));
  await waitFor(() => expect(mocks.submit).toHaveBeenCalledWith({ title: 'Солярис' }));
  for (const input of screen.getAllByRole<HTMLInputElement>('textbox')) {
    expect(input.disabled || input.readOnly).toBe(true);
  }

  await act(async () => reject(new Error('Offline')));
  expect(title.disabled || title.readOnly).toBe(false);
  fireEvent.change(title, { target: { value: 'Эдем' } });
  expect(title.value).toBe('Эдем');
});
