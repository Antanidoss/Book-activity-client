// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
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
vi.mock('query', () => ({ GET_BOOKS: {} }));
vi.mock('store', () => ({
  bookSelectors: { filter: 'filter', pageSize: 'size', paginationSkip: 'skip', sort: 'sort' },
  useAppSelector: (selector: 'filter' | 'size' | 'skip' | 'sort') =>
    ({ filter: mocks.filter, size: 10, skip: mocks.skip, sort: 'NEWEST' })[selector],
  useAppDispatch: () => mocks.dispatch,
  updateBookTotalCount: (n: number) => n,
  updateBookPageNumber: (n: number) => ({ type: 'page', payload: n }),
  updateBookFilter: (filter: unknown) => ({ type: 'filter', payload: filter }),
  clearBookFilter: () => ({}),
}));
vi.mock('common', () => ({ isBookDefaultFilter: () => false }));
vi.mock('commonComponents', () => ({ CustomSpin: () => <div>Loading</div> }));
vi.mock('./filter', () => ({ default: () => <div>Book filter</div> }));
vi.mock('./pagination', () => ({ default: () => null }));
vi.mock('./item', () => ({ default: ({ id }: { id: string }) => <div>Book {id}</div> }));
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
  const Search = () => <input aria-label="Search books by title" />;

  return {
    Button,
    Empty,
    Input: { Search },
    Row: Box,
    Select: () => null,
    Space: Box,
    Typography: { Paragraph: Box, Title: Box },
  };
});
import AllBooks from './index';

it('provides distinct side and bottom placements in a populated catalogue', async () => {
  mocks.getBooks.mockResolvedValue({
    data: { books: { items: [{ id: '1' }, { id: '2' }, { id: '3' }], totalCount: 3 } },
  });
  const { container } = render(<AllBooks />);
  await waitFor(() => expect(container.querySelector('#yandex_rtb_R-A-20647493-1')).toBeTruthy());
  expect(container.querySelector('#yandex_rtb_R-A-20647493-4-catalog-bottom')).toBeTruthy();
});

it('avoids consecutive ads when the page ends after two books', async () => {
  mocks.getBooks.mockResolvedValue({
    data: { books: { items: [{ id: '1' }, { id: '2' }], totalCount: 2 } },
  });
  const { container } = render(<AllBooks />);
  await screen.findByText('Book 2');
  expect(container.querySelectorAll('[id^="yandex_rtb_"]')).toHaveLength(1);
});

it('keeps the catalogue ad in the same grid as the books', async () => {
  mocks.getBooks.mockResolvedValue({
    data: { books: { items: [{ id: '1' }, { id: '2' }, { id: '3' }], totalCount: 3 } },
  });
  const { container } = render(<AllBooks />);
  await screen.findByText('Book 3');
  const ad = container.querySelector('#yandex_rtb_R-A-20647493-1')!;
  expect(ad.parentElement?.parentElement).toBe(screen.getByText('Book 2').parentElement);
  expect(ad.parentElement?.parentElement).toBe(screen.getByText('Book 3').parentElement);
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  mocks.skip = 0;
});

it('returns to the last existing catalogue page after the list shrinks', async () => {
  mocks.skip = 20;
  mocks.getBooks.mockResolvedValue({ data: { books: { items: [], totalCount: 10 } } });
  render(<AllBooks />);
  await waitFor(() => expect(mocks.dispatch).toHaveBeenCalledWith({ type: 'page', payload: 1 }));
});

it.each([
  [0, 1],
  [15, 2],
])('chooses the last page for %i catalogue results', async (total, page) => {
  mocks.skip = 20;
  mocks.getBooks.mockResolvedValue({ data: { books: { items: [], totalCount: total } } });
  render(<AllBooks />);
  await waitFor(() => expect(mocks.dispatch).toHaveBeenCalledWith({ type: 'page', payload: page }));
});

it('keeps the page on a failed request', async () => {
  mocks.skip = 20;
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
  expect(screen.getByLabelText('Search books by title')).toBeTruthy();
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

it('searches both book titles and author names', async () => {
  mocks.filter = { ...mocks.filter, bookTitle: 'missing' };
  mocks.getBooks.mockResolvedValue({ data: { books: { items: [], totalCount: 0 } } });
  render(<AllBooks />);
  await screen.findByText('Нет книг по выбранным фильтрам');
  expect(mocks.getBooks.mock.calls[0][0].variables.filter.and[0].or).toEqual([
    { title: { contains: 'missing' } },
    { bookAuthors: { some: { author: { firstName: { contains: 'missing' } } } } },
    { bookAuthors: { some: { author: { surname: { contains: 'missing' } } } } },
  ]);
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
