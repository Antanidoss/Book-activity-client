// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  user: { id: 'reader' },
  create: vi.fn(),
  completed: vi.fn(),
  refetch: vi.fn(),
}));
vi.mock('components/reader/api', () => ({ readerApi: mocks }));
vi.mock('@apollo/client', async (original) => ({
  ...(await original<typeof import('@apollo/client')>()),
  useQuery: (...args: unknown[]) => mocks.query(...args),
}));
vi.mock('store', () => ({
  userSelectors: { curUser: 'user', isAuthenticated: 'auth' },
  useAppSelector: (key: string) => (key === 'auth' ? true : mocks.user),
}));
import { instanceAxios } from 'api';
import WantedBooks, { PlannedBook } from './WantedBooks';

window.matchMedia = vi.fn().mockReturnValue({
  matches: false,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
});
beforeEach(() => {
  mocks.query.mockReturnValue({
    data: {
      wantedBooks: {
        totalCount: 1,
        items: [{ id: 'book', title: 'Planned book', coverUrl: '/api/books/book/cover?v=1' }],
      },
    },
    loading: false,
    refetch: mocks.refetch,
  });
  mocks.refetch.mockClear().mockResolvedValue({});
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({ data: [] });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  mocks.query.mockReset();
  mocks.user = { id: 'reader' };
});

it('allows a planned book cover and rejects empty or unsupported files before upload', async () => {
  const put = vi.spyOn(instanceAxios, 'put').mockResolvedValue({} as never);
  render(
    <MemoryRouter>
      <WantedBooks />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Изменить обложку' }));
  expect(screen.queryByText('Вернуть обложку из каталога')).toBeNull();
  const input = screen.getByLabelText('Выбрать обложку');
  for (const file of [
    new File([], 'empty.png', { type: 'image/png' }),
    new File(['x'], 'x.svg', { type: 'image/svg+xml' }),
  ]) {
    fireEvent.change(input, { target: { files: [file] } });
    expect(screen.getByRole('alert')).toBeTruthy();
  }

  expect(put).not.toHaveBeenCalled();
  const png = new File(['cover'], 'cover.png', { type: 'image/png' });
  fireEvent.change(input, { target: { files: [png] } });
  await waitFor(() => expect(mocks.refetch).toHaveBeenCalledOnce());
  expect(put).toHaveBeenCalledWith('/api/personal-covers/book', expect.any(FormData));
});

it('shares a single observer and only requests nearby or focused covers', () => {
  const targets: Element[] = [];
  let intersect!: (target: Element) => void;
  const observers = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: { target: Element; isIntersecting: boolean }[]) => void) {
        observers();
        intersect = (target) => callback([{ target, isIntersecting: true }]);
      }
      observe(target: Element) {
        targets.push(target);
      }
      disconnect() {}
    },
  );
  const items = ['First', 'Second', 'Third'].map((title) => ({
    id: title,
    title,
    coverUrl: '/' + title,
  }));
  mocks.query.mockReturnValue({ data: { wantedBooks: { totalCount: 3, items } } });
  const { container } = render(
    <MemoryRouter>
      <WantedBooks />
    </MemoryRouter>,
  );
  expect(container.querySelectorAll('img[src]')).toHaveLength(0);
  expect(observers).toHaveBeenCalledOnce();
  act(() => intersect(targets[0]));
  expect(screen.getByRole('img', { name: 'First' })).toBeTruthy();
  const link = screen.getAllByRole('link', { name: 'Second' })[0];
  act(() => link.focus());
  expect(document.activeElement).toBe(link);
  expect(screen.getByRole('img', { name: 'Second' })).toBeTruthy();
  expect(container.querySelectorAll('img[src]')).toHaveLength(2);
});

it('shows a book cover and heading that link to the book page', () => {
  mocks.query.mockReturnValue({
    data: {
      wantedBooks: {
        totalCount: 1,
        items: [{ id: 'book', title: 'Planned book', coverUrl: '/api/books/book/cover?v=1' }],
      },
    },
    loading: false,
  });
  render(
    <MemoryRouter>
      <WantedBooks />
    </MemoryRouter>,
  );
  const cover = screen.getByRole('img', { name: 'Planned book' });
  const heading = screen.getByRole('heading', { level: 4, name: 'Planned book' });
  expect(cover.closest('a')?.getAttribute('href')).toBe('/book?bookId=book');
  expect(heading.closest('a')?.getAttribute('href')).toBe('/book?bookId=book');
});

it('returns to the last available page when books disappear elsewhere', async () => {
  let afterDeletion = false;
  mocks.query.mockImplementation((_query, options) => {
    const secondPage = options.variables.skip === 40;
    if (secondPage) afterDeletion = true;
    const items = secondPage
      ? []
      : [{ id: 'book', title: 'Remaining book', coverUrl: '/api/books/book/cover?v=1' }];

    return {
      data: { wantedBooks: { totalCount: afterDeletion ? 40 : 41, items } },
      loading: false,
    };
  });
  render(
    <MemoryRouter>
      <WantedBooks />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByTitle('2'));
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Remaining book' })).toBeTruthy());
  expect(screen.queryByText('Список желаемого пока пуст')).toBeNull();
});

it('returns to page one and shows an empty list when all books disappear', async () => {
  let afterDeletion = false;
  mocks.query.mockImplementation((_query, options) => {
    if (options.variables.skip === 40) afterDeletion = true;

    return {
      data: {
        wantedBooks: {
          totalCount: afterDeletion ? 0 : 41,
          items: afterDeletion ? [] : [{ id: 'book', title: 'Book', coverUrl: null }],
        },
      },
      loading: false,
    };
  });
  render(
    <MemoryRouter>
      <WantedBooks />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByTitle('2'));
  await waitFor(() => expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(0));
  expect(screen.getByText('Список желаемого пока пуст')).toBeTruthy();
});

it('jumps to the last remaining page after several pages disappear', async () => {
  let afterDeletion = false;
  mocks.query.mockImplementation((_query, options) => {
    if (options.variables.skip === 120) afterDeletion = true;
    const items =
      options.variables.skip === 120
        ? []
        : [{ id: 'book', title: 'Remaining book', coverUrl: null }];

    return {
      data: { wantedBooks: { totalCount: afterDeletion ? 41 : 121, items } },
      loading: false,
    };
  });
  render(
    <MemoryRouter>
      <WantedBooks />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByTitle('4'));
  await waitFor(() => expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(40));
  expect(screen.getByRole('heading', { name: 'Remaining book' })).toBeTruthy();
});

it('starts on the first page when the current user changes', async () => {
  mocks.query.mockImplementation((_query, options) => ({
    data: {
      wantedBooks: {
        totalCount: options.variables.userId === 'reader' ? 121 : 41,
        items: [{ id: 'book', title: 'Book', coverUrl: null }],
      },
    },
    loading: false,
  }));
  const view = render(
    <MemoryRouter>
      <WantedBooks />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByTitle('4'));
  expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(120);
  mocks.user = { id: 'another' };
  view.rerender(
    <MemoryRouter>
      <WantedBooks />
    </MemoryRouter>,
  );
  await waitFor(() =>
    expect(mocks.query.mock.calls.at(-1)?.[1].variables).toMatchObject({
      userId: 'another',
      skip: 0,
    }),
  );
});

it('moves a wanted book to read using the existing add-book dialog', async () => {
  mocks.completed.mockResolvedValue({ activeBookId: 'active' });
  const save = vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
  render(
    <MemoryRouter>
      <WantedBooks />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Начал читать' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Прочитана' }));
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  expect(await screen.findByText('Книга добавлена как прочитанная.')).toBeTruthy();
  expect(mocks.completed).toHaveBeenCalledWith('book', []);
  fireEvent.click(screen.getByText('Закрыть'));
  expect(save).not.toHaveBeenCalled();
  await waitFor(() => expect(mocks.refetch).toHaveBeenCalled());
  save.mockRestore();
});

it('keeps the bookmark if adding the book fails or is cancelled', async () => {
  mocks.completed.mockClear().mockRejectedValueOnce(new Error('offline'));
  const save = vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
  render(
    <MemoryRouter>
      <WantedBooks />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Начал читать' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Прочитана' }));
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  expect(await screen.findByText('Не удалось добавить книгу. Попробуйте ещё раз.')).toBeTruthy();
  fireEvent.click(screen.getByText('Отмена'));
  expect(save).not.toHaveBeenCalled();
});

it('retries clearing a pre-existing bookmark on an already active book', async () => {
  mocks.query.mockReturnValue({
    data: {
      wantedBooks: { totalCount: 1, items: [{ id: 'book', title: 'Book', isActiveBook: true }] },
    },
    loading: false,
    refetch: mocks.refetch,
  });
  const save = vi
    .spyOn(instanceAxios, 'put')
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ status: 204 });
  render(
    <MemoryRouter>
      <WantedBooks />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: /Убрать из/ }));
  fireEvent.click(await screen.findByRole('button', { name: 'Повторить перенос книги' }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  expect(save).toHaveBeenCalledWith('/user/wanted-books/book', false, {
    headers: { 'Content-Type': 'application/json' },
  });
});

it('moves a wanted book to reading after uploading its file', async () => {
  mocks.create.mockClear().mockResolvedValueOnce({ activeBookId: 'active' });
  const save = vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
  render(
    <MemoryRouter>
      <WantedBooks />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Начал читать' }));
  const file = new File(['book'], 'book.epub');
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
  expect(await screen.findByText('book.epub')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  await screen.findByText('Файл успешно загружен.');
  expect(mocks.create).toHaveBeenCalledWith('book', file, []);
  fireEvent.click(screen.getByText('Закрыть'));
  expect(save).not.toHaveBeenCalled();
});

it('does not label a manually unbookmarked shelf book as wanted', () => {
  render(
    <MemoryRouter>
      <PlannedBook
        book={{ id: 'shelved', title: 'Kept', coverUrl: null, isWanted: false }}
        refresh={vi.fn()}
      />
    </MemoryRouter>,
  );
  expect(screen.queryByText('Буду читать')).toBeNull();
  expect(screen.getByRole('button', { name: 'Начал читать' })).toBeTruthy();
});
