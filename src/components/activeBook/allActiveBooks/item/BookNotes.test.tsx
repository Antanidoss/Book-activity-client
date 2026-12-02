// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('@apollo/client', () => ({ gql: () => ({}), useQuery: mocks.query }));
vi.mock('antd', () => {
  const Search = ({ onSearch }: any) => <button onClick={() => onSearch('quote')}>Search</button>;
  return {
    Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>,
    Input: { Search },
    Modal: ({ children, open }: any) => (open ? <div>{children}</div> : null),
    Empty: ({ description }: any) => <div>{description}</div>,
    Pagination: () => null,
    Spin: () => <div>Loading</div>,
    Typography: { Paragraph: ({ children }: any) => <p>{children}</p> },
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
    filter: { activeBookId: { eq: 'book-id' }, note: { contains: 'quote' } },
  });
  expect(screen.getByText('No public posts match your search')).toBeTruthy();
});
