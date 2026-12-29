// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  add: vi.fn(),
  remove: vi.fn(),
  refetch: vi.fn(),
  query: vi.fn(),
  deleteQuote: vi.fn(),
  userId: 'u1',
}));
vi.mock('@apollo/client', () => ({
  gql: () => ({}),
  useQuery: (...args: unknown[]) => mocks.query(...args),
}));
vi.mock('store', () => ({
  userSelectors: { isAuthenticated: 'auth', userId: 'id' },
  useAppSelector: (selector: string) => (selector === 'auth' ? true : mocks.userId),
}));
vi.mock('api', () => ({
  bookNoteApi: { addLike: mocks.add, removeLike: mocks.remove, deleteQuote: mocks.deleteQuote },
  isBadStatusCode: (status: number) => status >= 400,
}));
vi.mock('antd', () => {
  const List = Object.assign(
    ({ dataSource, renderItem }: any) => <div>{dataSource.map(renderItem)}</div>,
    { Item: ({ children }: any) => <div>{children}</div> },
  );

  return {
    Modal: { confirm: (options: any) => options.onOk() },
    Button: ({ children, onClick, ...props }: any) => (
      <button onClick={onClick} {...props}>
        {children}
      </button>
    ),
    Avatar: ({ icon }: any) => <span>{icon}</span>,
    List,
    Pagination: ({ onChange }: any) => <button onClick={() => onChange(2)}>Next page</button>,
    Typography: { Title: ({ children }: any) => <h2>{children}</h2> },
  };
});
import Quotes from './Quotes';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('likes a quote and loads ten quotes per page', async () => {
  mocks.query.mockReturnValue({
    data: {
      quotes: {
        totalCount: 11,
        items: [
          {
            id: 'q1',
            note: 'Passage',
            userId: 'u1',
            userName: 'Reader',
            bookId: 'b1',
            bookTitle: 'Book',
            hasLike: false,
            likesCount: 0,
          },
        ],
      },
    },
    refetch: mocks.refetch,
  });
  mocks.add.mockResolvedValue({ status: 200 });
  render(
    <MemoryRouter>
      <Quotes bookId="b1" />
    </MemoryRouter>,
  );
  expect(screen.getByText('Passage')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Нравится' }));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledWith('q1'));
  await waitFor(() => expect(mocks.refetch).toHaveBeenCalled());
  fireEvent.click(screen.getByText('Next page'));
  expect(mocks.query.mock.lastCall?.[1].variables).toMatchObject({
    bookId: 'b1',
    skip: 10,
    take: 10,
  });
});

it('allows only the owner to delete a quote and reloads the list', async () => {
  mocks.query.mockReturnValue({
    data: {
      quotes: {
        totalCount: 1,
        items: [
          {
            id: 'q1',
            note: 'Passage',
            userId: 'u1',
            userName: 'Reader',
            bookId: 'b1',
            bookTitle: 'Book',
            hasLike: false,
            likesCount: 0,
          },
        ],
      },
    },
    refetch: mocks.refetch,
  });
  mocks.deleteQuote.mockResolvedValue({ status: 200, data: { success: true } });
  const view = render(
    <MemoryRouter>
      <Quotes userId="u1" />
    </MemoryRouter>,
  );
  expect(screen.getByRole('button', { name: 'Нравится' }).style.marginInlineEnd).toBe('8px');
  fireEvent.click(screen.getByRole('button', { name: 'Удалить цитату' }));
  await waitFor(() => expect(mocks.deleteQuote).toHaveBeenCalledWith('q1'));
  await waitFor(() => expect(mocks.refetch).toHaveBeenCalled());
  mocks.userId = 'other';
  view.rerender(
    <MemoryRouter>
      <Quotes userId="u1" />
    </MemoryRouter>,
  );
  expect(screen.queryByRole('button', { name: 'Удалить цитату' })).toBeNull();
  mocks.userId = 'u1';
});

it('keeps the list unchanged when deletion fails', async () => {
  mocks.query.mockReturnValue({
    data: {
      quotes: {
        totalCount: 1,
        items: [
          {
            id: 'q1',
            note: 'Passage',
            userId: 'u1',
            userName: 'Reader',
            bookId: 'b1',
            bookTitle: 'Book',
            hasLike: false,
            likesCount: 0,
          },
        ],
      },
    },
    refetch: mocks.refetch,
  });
  mocks.deleteQuote.mockRejectedValue(new Error('failed'));
  render(
    <MemoryRouter>
      <Quotes userId="u1" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Удалить цитату' }));
  await waitFor(() => expect(mocks.deleteQuote).toHaveBeenCalled());
  expect(mocks.refetch).not.toHaveBeenCalled();
  expect(screen.getByText('Passage')).toBeTruthy();
});

it('returns to the last available page if quotes disappear elsewhere', async () => {
  mocks.query.mockImplementation((_query, options) => {
    const second = options.variables.skip === 10;

    return {
      data: {
        quotes: {
          totalCount: second ? 10 : 11,
          items: second
            ? []
            : [
                {
                  id: 'q1',
                  note: 'Remaining',
                  userId: 'u1',
                  bookId: 'b1',
                  bookTitle: 'Book',
                  likesCount: 0,
                  hasLike: false,
                },
              ],
        },
      },
      refetch: mocks.refetch,
    };
  });
  render(
    <MemoryRouter>
      <Quotes bookId="b1" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Next page'));
  await waitFor(() => expect(mocks.query.mock.lastCall?.[1].variables.skip).toBe(0));
  expect(screen.getByText('Remaining')).toBeTruthy();
});

it('starts the new book on its first page', async () => {
  mocks.query.mockReturnValue({
    data: { quotes: { totalCount: 21, items: [] } },
    refetch: mocks.refetch,
  });
  const view = render(
    <MemoryRouter>
      <Quotes bookId="b1" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Next page'));
  expect(mocks.query.mock.lastCall?.[1].variables.skip).toBe(10);
  view.rerender(
    <MemoryRouter>
      <Quotes bookId="b2" />
    </MemoryRouter>,
  );
  await waitFor(() =>
    expect(mocks.query.mock.lastCall?.[1].variables).toMatchObject({ bookId: 'b2', skip: 0 }),
  );
});

it('returns to the first page when the quote list becomes empty', async () => {
  mocks.query.mockImplementation((_query, options) => ({
    data: { quotes: { totalCount: options.variables.skip ? 0 : 11, items: [] } },
    refetch: mocks.refetch,
  }));
  render(
    <MemoryRouter>
      <Quotes userId="u1" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Next page'));
  await waitFor(() => expect(mocks.query.mock.lastCall?.[1].variables.skip).toBe(0));
});

it('retains the selected page and offers retry after an error', async () => {
  mocks.query.mockImplementation((_query, options) =>
    options.variables.skip
      ? { error: new Error('offline'), refetch: mocks.refetch }
      : { data: { quotes: { totalCount: 21, items: [] } }, refetch: mocks.refetch },
  );
  render(
    <MemoryRouter>
      <Quotes userId="u1" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Next page'));
  expect(screen.getByText('Не удалось загрузить цитаты.')).toBeTruthy();
  fireEvent.click(screen.getByText('Повторить'));
  expect(mocks.refetch).toHaveBeenCalled();
  expect(mocks.query.mock.lastCall?.[1].variables.skip).toBe(10);
});

it('offers the reader link only to the quote owner when a location exists', () => {
  mocks.query.mockReturnValue({
    data: {
      quotes: {
        totalCount: 1,
        items: [
          {
            id: 'q1',
            note: 'Passage',
            userId: 'u1',
            bookId: 'b1',
            bookTitle: 'Book',
            activeBookId: 'active',
            quoteFileVersion: 'v1',
            quoteLocation: 'pdf:4:2:8',
          },
        ],
      },
    },
    refetch: mocks.refetch,
  });
  const view = render(
    <MemoryRouter>
      <Quotes userId="u1" />
    </MemoryRouter>,
  );
  const reader = screen.getByRole('link', { name: 'Перейти к цитате в книге' });
  expect(reader.getAttribute('href')).toContain(
    '/reader/active?quoteFileVersion=v1&quoteLocation=pdf%3A4%3A2%3A8',
  );
  expect(reader.getAttribute('target')).toBeNull();
  mocks.userId = 'other';
  view.rerender(
    <MemoryRouter>
      <Quotes userId="u1" />
    </MemoryRouter>,
  );
  expect(screen.queryByRole('link', { name: 'Перейти к цитате в книге' })).toBeNull();
  mocks.userId = 'u1';
});

it('loads profile quotes four at a time', () => {
  const fetchMore = vi.fn().mockResolvedValue({});
  const items = Array.from({ length: 4 }, (_, i) => ({
    id: `q${i}`,
    note: `Quote ${i}`,
    userId: 'u1',
    bookId: 'b1',
    bookTitle: 'Book',
    likesCount: 0,
    hasLike: false,
  }));
  mocks.query.mockReturnValue({
    data: { quotes: { totalCount: 5, items } },
    refetch: mocks.refetch,
    fetchMore,
  });
  render(
    <MemoryRouter>
      <Quotes userId="u1" loadMore />
    </MemoryRouter>,
  );
  expect(mocks.query.mock.lastCall?.[1].variables).toMatchObject({ skip: 0, take: 4 });
  expect(screen.getByText('Quote 3')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Загрузить ещё' }));
  expect(fetchMore).toHaveBeenCalledWith(
    expect.objectContaining({ variables: { skip: 4, take: 4 } }),
  );
  const merge = fetchMore.mock.calls[0][0].updateQuery;
  expect(
    merge(
      { quotes: { items, totalCount: 5 } },
      { fetchMoreResult: { quotes: { items: [{ id: 'q4' }], totalCount: 5 } } },
    ).quotes.items,
  ).toHaveLength(5);
});

it('shows a linked book cover below a profile quote', () => {
  mocks.query.mockReturnValue({
    data: {
      quotes: {
        totalCount: 1,
        items: [
          {
            id: 'q1',
            note: 'Passage',
            userId: 'u1',
            bookId: 'b1',
            bookTitle: 'Book',
            bookCoverUrl: '/api/books/b1/cover?v=1',
            likesCount: 0,
          },
        ],
      },
    },
    refetch: mocks.refetch,
  });
  render(
    <MemoryRouter>
      <Quotes userId="u1" />
    </MemoryRouter>,
  );
  const link = screen.getByRole('link', { name: 'Book' });
  expect(link.getAttribute('href')).toBe('/book?bookId=b1');
  expect(screen.getByAltText('Book').getAttribute('src')).toContain(
    '/api/books/b1/cover-300-1.webp',
  );
  expect(
    screen.getByText('Passage').compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});

it('shows a book link when the cover is missing', () => {
  mocks.query.mockReturnValue({
    data: {
      quotes: {
        totalCount: 1,
        items: [
          {
            id: 'q1',
            note: 'Passage',
            userId: 'u1',
            bookId: 'b1',
            bookTitle: 'Book',
            bookCoverUrl: null,
            likesCount: 0,
          },
        ],
      },
    },
    refetch: mocks.refetch,
  });
  render(
    <MemoryRouter>
      <Quotes userId="u1" />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: 'Book' }).getAttribute('href')).toBe('/book?bookId=b1');
  expect(screen.queryByAltText('Book')).toBeNull();
});
