// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

vi.mock('query', () => ({
  GET_PROFILE_SHELVES: 'shelves',
  GET_PROFILE_SHELF_BOOKS: 'personal',
  GET_PROFILE_ACTIVE_BOOKS: 'active',
  GET_WANTED_BOOKS: 'wanted',
}));
const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('@apollo/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@apollo/client')>()),
  useQuery: (...args: unknown[]) => mocks.query(...args),
}));
const shelves = {
  reading: {
    totalCount: 1,
    items: [{ book: { id: 'a', title: 'In progress', coverUrl: null } }],
  },
  finished: {
    totalCount: 1,
    items: [{ book: { id: 'b', title: 'Complete', coverUrl: null } }],
  },
  wanted: { totalCount: 1, items: [{ id: 'c', title: 'Planned', coverUrl: null }] },
};
vi.mock('antd', () => ({
  Spin: () => <span>Loading</span>,
  Pagination: ({ current, onChange }: any) => (
    <button onClick={() => onChange(current + 1)}>Next page</button>
  ),
  Button: ({ children, onClick, ...props }: any) => (
    <button onClick={onClick} aria-label={props['aria-label']}>
      {children}
    </button>
  ),
  Modal: ({ open, title, children }: any) =>
    open ? (
      <div role="dialog" aria-label={title}>
        {children}
      </div>
    ) : null,
}));
import ProfileBooks from './ProfileBooks';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  mocks.query.mockReset();
});

it('mixes custom shelves with statuses, expands after six and opens by id, not position', () => {
  const custom = Array.from({ length: 4 }, (_, index) => ({
    id: 's-' + index,
    name: index === 0 ? 'Read' : 'Shelf ' + index,
    isPublic: index !== 0,
    count: index === 0 ? 12 : 0,
    books: index === 0 ? shelves.wanted.items : [],
  }));
  const profileShelves = {
    shelves: custom,
    order: ['s-0', 'Want to read', 's-1', 'Reading', 'Finished', 's-2', 's-3'],
  };
  mocks.query.mockImplementation((query: string) => ({
    data:
      query === 'shelves'
        ? { ...shelves, profileShelves }
        : {
            profileShelfBooks: { ...shelves.wanted, totalCount: 12 },
            wantedBooks: shelves.wanted,
          },
  }));
  render(
    <MemoryRouter>
      <ProfileBooks userId="owner" isOwner />
    </MemoryRouter>,
  );
  expect(screen.getAllByText('Все')).toHaveLength(6);
  expect(screen.getByText('Read')).toBeTruthy();
  expect(screen.getByText('12 книг')).toBeTruthy();
  expect(screen.getByLabelText('Приватная полка')).toBeTruthy();
  expect(screen.queryByText('Shelf 3')).toBeNull();
  fireEvent.click(screen.getByText('Показать все полки'));
  expect(screen.getByText('Shelf 3')).toBeTruthy();
  fireEvent.click(screen.getByText('Свернуть полки'));
  expect(screen.queryByText('Shelf 3')).toBeNull();
  fireEvent.click(screen.getAllByText('Все')[0]);
  const dialog = screen.getByRole('dialog', { name: 'Read' });
  expect(within(dialog).getAllByText('Planned').length).toBeGreaterThan(0);
  fireEvent.click(within(dialog).getByText('Next page'));
  expect(mocks.query).toHaveBeenLastCalledWith(
    'personal',
    expect.objectContaining({
      variables: { userId: 'owner', shelfId: 's-0', skip: 10, take: 10 },
    }),
  );
  fireEvent.click(screen.getAllByText('Все')[1]);
  expect(mocks.query).toHaveBeenLastCalledWith(
    'wanted',
    expect.objectContaining({
      variables: { userId: 'owner', skip: 0, take: 10 },
    }),
  );
});

it('shows only published custom shelves on a different profile', () => {
  const profileShelves = {
    shelves: [
      { id: 'a', name: 'Visible', isPublic: true, count: 0, books: [] },
      { id: 'b', name: 'Hidden', isPublic: false, count: 0, books: [] },
    ],
    order: ['Reading', 'Finished', 'Want to read', 'a', 'b'],
  };
  mocks.query.mockReturnValue({ data: { ...shelves, profileShelves } });
  render(
    <MemoryRouter>
      <ProfileBooks userId="other" />
    </MemoryRouter>,
  );
  expect(screen.getByText('Visible')).toBeTruthy();
  expect(screen.queryByText('Hidden')).toBeNull();
  expect(screen.queryByText('Показать все полки')).toBeNull();
});

it('coalesces focus on both the cards and open shelf but honors shelf changes', async () => {
  const cards = vi.fn().mockResolvedValue({});
  const list = vi.fn().mockResolvedValue({});
  mocks.query.mockImplementation((query: string) =>
    query === 'shelves'
      ? { data: shelves, refetch: cards }
      : { data: { activeBooks: shelves.reading }, refetch: list },
  );
  render(
    <MemoryRouter>
      <ProfileBooks userId="reader" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getAllByText('Все')[0]);
  fireEvent.focus(window);
  expect(cards).not.toHaveBeenCalled();
  expect(list).not.toHaveBeenCalled();
  fireEvent(window, new Event('shelves-updated'));
  await Promise.resolve();
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 30_000);
  fireEvent(window, new Event('focus'));
  fireEvent(window, new Event('focus'));
  expect(cards).toHaveBeenCalledTimes(2);
  expect(list).toHaveBeenCalledTimes(2);
});

it('retries a failed shelf refresh on the next focus', async () => {
  const refetch = vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue({});
  mocks.query.mockReturnValue({ data: shelves, refetch });
  render(
    <MemoryRouter>
      <ProfileBooks userId="reader" />
    </MemoryRouter>,
  );
  fireEvent(window, new Event('shelves-updated'));
  await waitFor(() => expect(refetch).toHaveBeenCalledOnce());
  fireEvent.focus(window);
  fireEvent.focus(window);
  expect(refetch).toHaveBeenCalledTimes(2);
});

it('defers profile covers until focus, preserving the text fallback', () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  const book = { id: 'a', title: 'Novel', coverUrl: '/cover' };
  mocks.query.mockReturnValue({ data: { ...shelves, wanted: { totalCount: 1, items: [book] } } });
  const { container } = render(
    <MemoryRouter>
      <ProfileBooks userId="reader" />
    </MemoryRouter>,
  );
  const link = screen.getByRole('link', { name: book.title });
  expect(container.querySelector('img[src]')).toBeNull();
  fireEvent.focus(link);
  const cover = screen.getByRole('img', { name: book.title });
  fireEvent.error(cover);
  expect(screen.getByText(book.title).closest('a')).toBe(link);
});

it('shows the three book shelves without category navigation', () => {
  mocks.query.mockImplementation((query: string) => ({
    data: query === 'shelves' ? shelves : { activeBooks: shelves.reading },
    loading: false,
  }));
  render(
    <MemoryRouter>
      <ProfileBooks userId="user" />
    </MemoryRouter>,
  );
  expect(screen.getByText('Сейчас читает')).toBeTruthy();
  expect(screen.getByText('Прочитано')).toBeTruthy();
  expect(screen.getByText('Буду читать')).toBeTruthy();
  expect(screen.queryByLabelText('Следующие разделы книг')).toBeNull();
  expect(screen.queryByText('Не дочитано')).toBeNull();
  fireEvent.click(screen.getAllByText('Все')[0]);
  const dialog = screen.getByRole('dialog', { name: 'Сейчас читает' });
  expect(within(dialog).getAllByText('In progress').length).toBeGreaterThan(0);
  expect(within(dialog).queryByText('Complete')).toBeNull();
});

it('opens the same external-only cover on the shelf and in its full list', () => {
  const book = { id: 'external', title: 'Solaris', coverUrl: null, openLibraryCoverId: 345 };
  const reading = { totalCount: 1, items: [{ book }] };
  mocks.query.mockImplementation((query: string) => ({
    data: query === 'shelves' ? { ...shelves, reading } : { activeBooks: reading },
  }));
  render(
    <MemoryRouter>
      <ProfileBooks userId="reader" />
    </MemoryRouter>,
  );
  const cover = screen.getByRole('img', { name: book.title });
  expect(cover.getAttribute('src')).toContain('/b/id/345-M.jpg');
  fireEvent.click(screen.getAllByText('Все')[0]);
  expect(
    within(screen.getByRole('dialog')).getByRole('img', { name: book.title }).getAttribute('src'),
  ).toBe(cover.getAttribute('src'));
});

it.each(['active', 'wanted'])('returns to the last page when %s books disappear', async (kind) => {
  let deleted = false;
  mocks.query.mockImplementation((query: string, options: any) => {
    if (query === 'shelves') return { data: shelves, loading: false };
    const second = options.variables.skip === 10;
    if (second) deleted = true;
    const book = { id: 'remaining', title: 'Remaining book', coverUrl: null };
    const result = {
      totalCount: deleted ? 10 : 11,
      items: second ? [] : [query === 'wanted' ? book : { book }],
    };

    return {
      data: { [query === 'wanted' ? 'wantedBooks' : 'activeBooks']: result },
      loading: false,
    };
  });
  render(
    <MemoryRouter>
      <ProfileBooks userId="user" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getAllByText('Все')[kind === 'wanted' ? 2 : 0]);
  const dialog = screen.getByRole('dialog');
  fireEvent.click(within(dialog).getByText('Next page'));
  await waitFor(() =>
    expect(within(dialog).getAllByText('Remaining book').length).toBeGreaterThan(0),
  );
  expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(0);
});

it('resets the selected shelf page when the profile changes', async () => {
  mocks.query.mockImplementation((query: string) => ({
    data:
      query === 'shelves'
        ? shelves
        : {
            activeBooks: {
              totalCount: 21,
              items: [{ book: { id: 'a', title: 'Book', coverUrl: null } }],
            },
          },
    loading: false,
  }));
  const view = render(
    <MemoryRouter>
      <ProfileBooks userId="first" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getAllByText('Все')[0]);
  fireEvent.click(within(screen.getByRole('dialog')).getByText('Next page'));
  view.rerender(
    <MemoryRouter>
      <ProfileBooks userId="second" />
    </MemoryRouter>,
  );
  await waitFor(() =>
    expect(mocks.query.mock.calls.at(-1)?.[1].variables).toMatchObject({
      userId: 'second',
      skip: 0,
    }),
  );
});

it('resets to the first page when the shelf becomes empty', async () => {
  let deleted = false;
  mocks.query.mockImplementation((query: string, options: any) => {
    if (query === 'shelves') return { data: shelves, loading: false };
    const second = options.variables.skip === 10;
    if (second) deleted = true;

    return {
      data: {
        activeBooks: {
          totalCount: deleted ? 0 : 11,
          items: deleted ? [] : [{ book: { id: 'a', title: 'Book', coverUrl: null } }],
        },
      },
      loading: false,
    };
  });
  render(
    <MemoryRouter>
      <ProfileBooks userId="user" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getAllByText('Все')[0]);
  fireEvent.click(within(screen.getByRole('dialog')).getByText('Next page'));
  await waitFor(() => expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(0));
  expect(within(screen.getByRole('dialog')).queryByText('Book')).toBeNull();
});

it('opens a different shelf on its first page', () => {
  mocks.query.mockImplementation((query: string) => ({
    data:
      query === 'shelves'
        ? shelves
        : {
            activeBooks: { totalCount: 21, items: [] },
            wantedBooks: { totalCount: 21, items: [] },
          },
    loading: false,
  }));
  render(
    <MemoryRouter>
      <ProfileBooks userId="user" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getAllByText('Все')[0]);
  fireEvent.click(within(screen.getByRole('dialog')).getByText('Next page'));
  fireEvent.click(screen.getAllByText('Все')[2]);
  expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(0);
});
