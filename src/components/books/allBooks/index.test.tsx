// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  params: new URLSearchParams(),
  getBooks: vi.fn(),
  dispatch: vi.fn(),
  skip: 0,
  filter: {
    categories: [],
    averageRatingFrom: 0,
    averageRatingTo: 5,
    bookTitle: 'missing',
    author: undefined as { value: string; label: string } | undefined,
  },
}));
vi.mock('@apollo/client', () => ({ useLazyQuery: () => [mocks.getBooks] }));
vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useSearchParams: () => [mocks.params, vi.fn()],
}));
vi.mock('query', () => ({
  GET_BOOKS: {},
  GET_BOOKS_BY_TAG: {},
  GET_BOOK_SUGGESTIONS: {},
  GET_TAGGED_BOOK_SUGGESTIONS: {},
}));
vi.mock('store', () => ({
  userSelectors: { userId: 'viewer' },
  bookSelectors: { filter: 'filter', anchorIndex: 'skip', sort: 'sort' },
  useAppSelector: (selector: 'filter' | 'skip' | 'sort') =>
    ({ filter: mocks.filter, skip: mocks.skip, sort: 'NEWEST' })[selector],
  useAppDispatch: () => mocks.dispatch,
  updateBookTotalCount: (n: number) => n,
  updateBookAnchor: (n: number) => ({ type: 'anchor', payload: n }),
  updateBookFilter: (filter: unknown) => ({ type: 'filter', payload: filter }),
  clearBookFilter: () => ({}),
}));
vi.mock('common', () => ({ isBookDefaultFilter: () => false }));
vi.mock('commonComponents', () => ({ CustomSpin: () => <div>Loading</div> }));
vi.mock('./filter', () => ({ default: () => <div>Book filter</div> }));
vi.mock('./LibraryTour', () => ({ default: () => null }));
vi.mock('./pagination', () => ({ default: () => null }));
vi.mock('./item', () => ({
  default: ({ book }: { book: { id: string } }) => <div>Book {book.id}</div>,
}));
vi.mock('@ant-design/icons', () => ({ FrownOutlined: () => null }));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  const Button = ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>;
  const Empty = ({ description, children }: any) => (
    <div>
      {description}
      {children}
    </div>
  );
  const Search = (props: React.AriaAttributes) => <input aria-label={props['aria-label']} />;

  return {
    Button,
    Empty,
    Input: { Search },
    Segmented: () => null,
    Row: Box,
    Select: () => null,
    Space: Box,
    Typography: { Paragraph: Box, Title: Box },
  };
});
import AllBooks from './index';

it('leaves short search results free of mobile banners', async () => {
  mocks.getBooks.mockResolvedValue({
    data: { books: { items: [{ id: '1' }, { id: '2' }], totalCount: 2 } },
  });
  const { container } = render(<AllBooks />);
  await screen.findByText('Book 2');
  expect(container.querySelectorAll('[id^="yandex_rtb_"]')).toHaveLength(0);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.skip = 0;
});

it('keeps the total for pagination without showing a result count', async () => {
  mocks.getBooks.mockResolvedValue({ data: { books: { items: [{ id: '1' }], totalCount: 500 } } });
  render(<AllBooks />);
  await screen.findByText('Book 1');
  expect(screen.queryByText(/Найдено:/)).toBeNull();
  expect(mocks.dispatch).toHaveBeenCalledWith(500);
});

it('returns to the last existing catalogue page after the list shrinks', async () => {
  mocks.skip = 80;
  mocks.getBooks.mockResolvedValue({ data: { books: { items: [], totalCount: 10 } } });
  render(<AllBooks />);
  await waitFor(() => expect(mocks.dispatch).toHaveBeenCalledWith({ type: 'anchor', payload: 0 }));
});

it.each([
  [0, 0],
  [55, 40],
])('chooses the last page for %i catalogue results', async (total, offset) => {
  mocks.skip = 80;
  mocks.getBooks.mockResolvedValue({ data: { books: { items: [], totalCount: total } } });
  render(<AllBooks />);
  await waitFor(() =>
    expect(mocks.dispatch).toHaveBeenCalledWith({ type: 'anchor', payload: offset }),
  );
});

it('keeps the page on a failed request', async () => {
  mocks.skip = 80;
  mocks.getBooks.mockRejectedValue(new Error('offline'));
  render(<AllBooks />);
  await screen.findByText('Не удалось загрузить книги.');
  expect(mocks.dispatch).not.toHaveBeenCalled();
});

it('keeps the filter available when no books match', async () => {
  mocks.getBooks.mockResolvedValue({ data: { books: { items: [], totalCount: 0 } } });
  const { container } = render(<AllBooks />);
  await screen.findByText('Нет книг по выбранным фильтрам');
  expect(container.querySelector('[id^="yandex_rtb_"]')).toBeNull();
  expect(screen.getByText('Book filter')).toBeTruthy();
  expect(screen.getByLabelText('Поиск книг по названию, автору, ISBN или метке')).toBeTruthy();
});

it('ignores a response from an older filter', async () => {
  let resolveOld!: (result: unknown) => void;
  mocks.getBooks.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveOld = resolve;
    }),
  );
  const { rerender } = render(<AllBooks />);
  mocks.filter = { ...mocks.filter, bookTitle: 'new' };
  mocks.getBooks.mockResolvedValueOnce({ data: { books: { items: [], totalCount: 0 } } });
  rerender(<AllBooks />);
  await screen.findByText('Нет книг по выбранным фильтрам');
  resolveOld({ data: { books: { items: [], totalCount: 42 } } });
  await waitFor(() => expect(mocks.dispatch).toHaveBeenCalledTimes(1));
});

it('sends the catalogue search term', async () => {
  mocks.filter = { ...mocks.filter, bookTitle: 'missing' };
  mocks.getBooks.mockResolvedValue({ data: { books: { items: [], totalCount: 0 } } });
  render(<AllBooks />);
  await screen.findByText('Нет книг по выбранным фильтрам');
  expect(mocks.getBooks.mock.calls[0][0].variables.search).toBe('missing');
});

it('filters books by the selected author id', async () => {
  mocks.filter = {
    ...mocks.filter,
    bookTitle: '',
    author: { value: 'author-2', label: 'Charlotte Brontë' },
  };
  mocks.getBooks.mockResolvedValue({ data: { books: { items: [], totalCount: 0 } } });
  render(<AllBooks />);
  await screen.findByText('Нет книг по выбранным фильтрам');
  expect(mocks.getBooks.mock.calls[0][0].variables.filter.and).toContainEqual({
    bookAuthors: { some: { author: { id: { eq: 'author-2' } } } },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Charlotte Brontë ×' }));
  expect(mocks.dispatch).toHaveBeenCalledWith({
    type: 'filter',
    payload: { ...mocks.filter, author: undefined },
  });
});

it('localizes a rejected rating without showing server diagnostics', async () => {
  mocks.getBooks.mockResolvedValue({
    error: { graphQLErrors: [{ message: 'diagnostics', extensions: { errorCode: 4030 } }] },
  });
  render(<AllBooks />);
  await screen.findByText('Выберите диапазон рейтинга от 0 до 5.');
  expect(screen.queryByText('diagnostics')).toBeNull();
});
