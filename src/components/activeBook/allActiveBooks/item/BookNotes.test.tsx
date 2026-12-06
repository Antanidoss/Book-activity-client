// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('components/common/DeleteQuote', () => ({
  default: ({ id }: any) => <button>Delete {id}</button>,
}));
vi.mock('@apollo/client', () => ({ gql: () => ({}), useQuery: mocks.query }));
vi.mock('antd', () => {
  const Search = ({ onSearch }: any) => <button onClick={() => onSearch('quote')}>Search</button>;

  return {
    Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>,
    Input: { Search },
    Modal: ({ children, open }: any) => (open ? <div>{children}</div> : null),
    Empty: ({ description }: any) => <div>{description}</div>,
    Pagination: ({ current, onChange }: any) => (
      <button onClick={() => onChange(current + 1)}>Next page</button>
    ),
    Spin: () => <div>Loading</div>,
    Typography: { Paragraph: ({ children, style }: any) => <p style={style}>{children}</p> },
  };
});
import BookNotes from './BookNotes';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it('searches notes belonging to the selected active book', () => {
  mocks.query.mockReturnValue({
    data: { bookNotes: { items: [], totalCount: 0 } },
    loading: false,
  });
  render(<BookNotes activeBookId="book-id" />);
  fireEvent.click(screen.getByText('View public posts'));
  fireEvent.click(screen.getByText('Search'));
  expect(mocks.query.mock.lastCall?.[1].variables).toEqual({
    skip: 0,
    take: 20,
    activeBookId: 'book-id',
    filter: { activeBookId: { eq: 'book-id' }, note: { contains: 'quote' } },
  });
  expect(screen.getByText('No public posts match your search')).toBeTruthy();
});

it('links a quote with a saved location to the reader', () => {
  mocks.query.mockReturnValue({
    data: {
      bookNotes: { items: [{ id: 'q1', note: 'Quote', isQuote: true }], totalCount: 1 },
      quoteLocations: [{ id: 'q1', quoteFileVersion: 'v1', quoteLocation: 'pdf:2:1:4' }],
    },
    loading: false,
  });
  render(
    <MemoryRouter>
      <BookNotes activeBookId="book-id" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('View public posts'));
  expect(screen.getByRole('link', { name: 'Open quote in reader' }).getAttribute('href')).toContain(
    '/reader/book-id?quoteFileVersion=v1&quoteLocation=pdf%3A2%3A1%3A4',
  );
});

it('uses the same neutral style for previously colored quotes', () => {
  mocks.query.mockReturnValue({
    data: {
      bookNotes: {
        items: [
          { id: '1', note: 'First quote', noteColor: '#ff0000', noteTextColor: '#ffffff' },
          { id: '2', note: 'Second quote', noteColor: '#000000', noteTextColor: '#ff0000' },
        ],
        totalCount: 2,
      },
    },
    loading: false,
  });
  render(<BookNotes activeBookId="book-id" />);
  fireEvent.click(screen.getByText('View public posts'));
  const first = screen.getByText('First quote');
  const second = screen.getByText('Second quote');
  expect(first.style.backgroundColor).toBe(second.style.backgroundColor);
  expect(first.style.color).toBe(second.style.color);
  expect(first.style.backgroundColor).toBe('rgb(246, 243, 237)');
});

it('offers deletion only for published quotes in the active book', () => {
  mocks.query.mockReturnValue({
    data: {
      bookNotes: {
        items: [
          { id: 'q1', note: 'Quote', isQuote: true },
          { id: 'n1', note: 'Note', isQuote: false },
        ],
        totalCount: 2,
      },
    },
    loading: false,
  });
  render(<BookNotes activeBookId="book-id" />);
  fireEvent.click(screen.getByText('View public posts'));
  expect(screen.getByText('Delete q1')).toBeTruthy();
  expect(screen.queryByText('Delete n1')).toBeNull();
});

it('returns to the last page if posts disappear in another session', async () => {
  let deleted = false;
  mocks.query.mockImplementation((_query, { variables }) => {
    const second = variables.skip === 20;
    if (second) deleted = true;

    return {
      data: {
        bookNotes: {
          totalCount: deleted ? 20 : 21,
          items: second ? [] : [{ id: 'q', note: 'Remaining quote', isQuote: false }],
        },
      },
      loading: false,
    };
  });
  render(<BookNotes activeBookId="book-id" />);
  fireEvent.click(screen.getByText('View public posts'));
  fireEvent.click(screen.getByText('Next page'));
  await waitFor(() => expect(mocks.query.mock.lastCall?.[1].variables.skip).toBe(0));
  expect(screen.getByText('Remaining quote')).toBeTruthy();
});

it('returns to page one when the list becomes empty', async () => {
  let deleted = false;
  mocks.query.mockImplementation((_query, { variables }) => {
    if (variables.skip === 20) deleted = true;

    return {
      data: {
        bookNotes: {
          totalCount: deleted ? 0 : 21,
          items: deleted ? [] : [{ id: 'q', note: 'Quote', isQuote: false }],
        },
      },
      loading: false,
    };
  });
  render(<BookNotes activeBookId="book-id" />);
  fireEvent.click(screen.getByText('View public posts'));
  fireEvent.click(screen.getByText('Next page'));
  await waitFor(() => expect(mocks.query.mock.lastCall?.[1].variables.skip).toBe(0));
  expect(screen.getByText('No public posts yet')).toBeTruthy();
});

it('starts on page one when the selected book changes', () => {
  mocks.query.mockReturnValue({
    data: { bookNotes: { totalCount: 21, items: [{ id: 'q', note: 'Quote', isQuote: false }] } },
    loading: false,
  });
  const { rerender } = render(<BookNotes activeBookId="first" />);
  fireEvent.click(screen.getByText('View public posts'));
  fireEvent.click(screen.getByText('Next page'));
  expect(mocks.query.mock.lastCall?.[1].variables.skip).toBe(20);
  rerender(<BookNotes activeBookId="second" />);
  expect(mocks.query.mock.lastCall?.[1].variables.skip).toBe(0);
  expect(mocks.query.mock.lastCall?.[1].variables.activeBookId).toBe('second');
});

it('keeps the page and offers retry when loading fails', () => {
  const refetch = vi.fn();
  mocks.query.mockImplementation((_query, { variables }) =>
    variables.skip === 20
      ? { error: new Error('offline'), loading: false, refetch }
      : {
          data: {
            bookNotes: { totalCount: 21, items: [{ id: 'q', note: 'Quote', isQuote: false }] },
          },
          loading: false,
          refetch,
        },
  );
  render(<BookNotes activeBookId="book-id" />);
  fireEvent.click(screen.getByText('View public posts'));
  fireEvent.click(screen.getByText('Next page'));
  fireEvent.click(screen.getByText('Try again'));
  expect(refetch).toHaveBeenCalledOnce();
  expect(mocks.query.mock.lastCall?.[1].variables.skip).toBe(20);
});
