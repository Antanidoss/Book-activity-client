// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({ create: vi.fn(), completed: vi.fn() }));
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
  fireEvent.click(screen.getByText('Add to my books'));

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
    fireEvent.click(screen.getByRole('button', { name: 'Add book' }));
    expect(await screen.findByText('File uploaded successfully.')).toBeTruthy();
    expect(mocks.create).toHaveBeenCalledWith('book-id', file);
    expect(screen.getByRole('link', { name: 'Open book' }).getAttribute('href')).toBe(
      '/reader/active-id',
    );
    expect(done).not.toHaveBeenCalled();
  },
);

test('shows a failed upload and allows retry', async () => {
  mocks.create
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ activeBookId: 'active-id' });
  open();
  const file = new File(['pdf'], 'book.pdf');
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
  expect(await screen.findByText('book.pdf')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Add book' }));
  expect(await screen.findByText('File upload failed. Try again.')).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Retry upload/ })).toHaveProperty('disabled', false),
  );
  fireEvent.click(screen.getByRole('button', { name: /Retry upload/ }));
  expect(await screen.findByText('File uploaded successfully.')).toBeTruthy();
  expect(mocks.create).toHaveBeenCalledTimes(2);
});

test('requires a supported file before adding the book', async () => {
  open();
  fireEvent.click(screen.getByRole('button', { name: 'Add book' }));
  expect(await screen.findByText('Choose a PDF or EPUB file up to 50 MB.')).toBeTruthy();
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
  expect(screen.getByText(/Для отслеживания чтения загрузите файл PDF или EPUB/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Файл книги' })).toBeTruthy();
  localStorage.removeItem('language');
  document.documentElement.lang = 'en';
});

test('adds an already read book without a file', async () => {
  open();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Already read' }));
  expect(document.querySelector('input[type="file"]')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Add book' }));
  expect(await screen.findByText('Book added as read.')).toBeTruthy();
  expect(mocks.completed).toHaveBeenCalledWith('book-id');
  expect(mocks.create).not.toHaveBeenCalled();
});

test('retries adding a read book after an error', async () => {
  mocks.completed
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ activeBookId: 'active-id' });
  open();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Already read' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add book' }));
  expect(await screen.findByText('Could not add the book. Try again.')).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Add book/ })).toHaveProperty('disabled', false),
  );
  fireEvent.click(screen.getByRole('button', { name: /Add book/ }));
  expect(await screen.findByText('Book added as read.')).toBeTruthy();
});
