// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({ create: vi.fn(), completed: vi.fn(), paper: vi.fn() }));
vi.mock('store', () => ({
  userSelectors: { isAuthenticated: () => true },
  useAppSelector: () => true,
}));
vi.mock('components/reader/api', () => ({ readerApi: mocks }));
import AddActiveBook from './index';

afterEach(cleanup);
beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: () => ({
      matches: false,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
  vi.clearAllMocks();
  mocks.create.mockResolvedValue({ activeBookId: 'active-id' });
  mocks.completed.mockResolvedValue({ activeBookId: 'active-id' });
});

function open() {
  const done = vi.fn();
  render(
    <MemoryRouter>
      <AddActiveBook bookId="book-id" onAddActiveBookSuccess={done} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Добавить в мои книги'));

  return done;
}

test.each(['book.pdf', 'book.epub'])(
  'adds %s without page fields or automatic navigation',
  async (name) => {
    const done = open();
    const file = new File(['file'], name);
    fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
    expect(await screen.findByText(name)).toBeTruthy();
    expect(screen.queryByLabelText('Pages read')).toBeNull();
    expect(screen.queryByLabelText('Total pages')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
    expect(await screen.findByText('Файл успешно загружен.')).toBeTruthy();
    expect(mocks.create).toHaveBeenCalledWith('book-id', file);
    expect(screen.getByRole('link', { name: 'Открыть книгу' }).getAttribute('href')).toBe(
      '/reader/active-id',
    );
    expect(done).not.toHaveBeenCalled();
  },
);

test('keeps the displayed book file consistent with the file being uploaded', async () => {
  mocks.create.mockReturnValueOnce(new Promise(() => {}));
  open();
  const file = new File(['first'], 'first.pdf');
  fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
  await screen.findByText(file.name);
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  await waitFor(() => expect(mocks.create).toHaveBeenCalledWith('book-id', file));
  const picker = screen.getByRole('button', { name: 'Файл книги' }) as HTMLButtonElement;
  const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
  if (!picker.disabled && !input.disabled) {
    fireEvent.change(input, { target: { files: [new File(['second'], 'second.epub')] } });
    await act(async () => {});
  }

  expect(screen.queryByText('second.epub')).toBeNull();
  expect(screen.getByText(file.name)).toBeTruthy();
});

test('shows a failed upload and allows retry', async () => {
  mocks.create
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ activeBookId: 'active-id' });
  open();
  const file = new File(['pdf'], 'book.pdf');
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
  expect(await screen.findByText('book.pdf')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  expect(await screen.findByText('Не удалось загрузить файл. Попробуйте ещё раз.')).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Повторить загрузку/ })).toHaveProperty(
      'disabled',
      false,
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: /Повторить загрузку/ }));
  expect(await screen.findByText('Файл успешно загружен.')).toBeTruthy();
  expect(mocks.create).toHaveBeenCalledTimes(2);
});

test('requires a supported file before adding the book', async () => {
  open();
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  expect(await screen.findByText('Выберите файл PDF или EPUB размером до 50 МБ.')).toBeTruthy();
  expect(mocks.create).not.toHaveBeenCalled();
});

test('shows the file upload flow in Russian', async () => {
  localStorage.setItem('language', 'ru');
  const { LanguageProvider } = await import('app/language');
  render(
    <LanguageProvider>
      <MemoryRouter>
        <AddActiveBook bookId="book-id" />
      </MemoryRouter>
    </LanguageProvider>,
  );
  fireEvent.click(screen.getByText('Добавить в мои книги'));
  expect(screen.getByText(/Загрузите файл PDF или EPUB/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Файл книги' })).toBeTruthy();
  localStorage.removeItem('language');
  document.documentElement.lang = 'ru';
});

test('adds an already read book without a file', async () => {
  open();
  fireEvent.click(screen.getByRole('radio', { name: 'Уже прочитана' }));
  expect(document.querySelector('input[type="file"]')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  expect(await screen.findByText('Книга добавлена как прочитанная.')).toBeTruthy();
  expect(mocks.completed).toHaveBeenCalledWith('book-id');
  expect(mocks.create).not.toHaveBeenCalled();
});

test('retries adding a read book after an error', async () => {
  mocks.completed
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ activeBookId: 'active-id' });
  open();
  fireEvent.click(screen.getByRole('radio', { name: 'Уже прочитана' }));
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  expect(await screen.findByText('Не удалось добавить книгу. Попробуйте ещё раз.')).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Добавить книгу/ })).toHaveProperty(
      'disabled',
      false,
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: /Добавить книгу/ }));
  expect(await screen.findByText('Книга добавлена как прочитанная.')).toBeTruthy();
});

test('validates paper pages and adds a print book without uploading a file', async () => {
  mocks.paper.mockResolvedValue({ activeBookId: 'paper-id' });
  open();
  fireEvent.click(screen.getByRole('radio', { name: 'Читаю на бумаге' }));
  expect(document.querySelector('input[type="file"]')).toBeNull();
  const submit = screen.getByRole('button', { name: 'Добавить книгу' });
  const total = screen.getByRole('spinbutton', { name: 'Всего страниц' });
  const page = screen.getByRole('spinbutton', { name: 'Текущая страница' });
  expect(page).toHaveProperty('value', '0');
  fireEvent.click(submit);
  expect(mocks.paper).not.toHaveBeenCalled();
  fireEvent.change(total, { target: { value: '100' } });
  fireEvent.change(page, { target: { value: '101' } });
  fireEvent.click(submit);
  expect(mocks.paper).not.toHaveBeenCalled();
  fireEvent.change(page, { target: { value: '12' } });
  fireEvent.click(submit);
  expect(await screen.findByText('Книга добавлена')).toBeTruthy();
  expect(mocks.paper).toHaveBeenCalledWith('book-id', 100, 12);
  expect(mocks.create).not.toHaveBeenCalled();
  expect(screen.queryByRole('link', { name: 'Открыть книгу' })).toBeNull();
});
