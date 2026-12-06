// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

vi.mock('query', () => ({
  GET_PROFILE_SHELVES: 'shelves',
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
    items: [{ book: { id: 'a', title: 'In progress', imageDataBase64: null } }],
  },
  finished: {
    totalCount: 1,
    items: [{ book: { id: 'b', title: 'Complete', imageDataBase64: null } }],
  },
  wanted: { totalCount: 1, items: [{ id: 'c', title: 'Planned', imageDataBase64: null }] },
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
  mocks.query.mockReset();
});
it('shows reading, read and wanted books and moves to unfinished books', () => {
  mocks.query.mockImplementation((query: string) => ({
    data: query === 'shelves' ? shelves : { activeBooks: shelves.reading },
    loading: false,
  }));
  render(
    <MemoryRouter>
      <ProfileBooks userId="user" />
    </MemoryRouter>,
  );
  expect(screen.getByText('Currently reading')).toBeTruthy();
  expect(screen.getByText('Read')).toBeTruthy();
  expect(screen.getByText('Want to read')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Next book categories'));
  expect(screen.queryByText('Currently reading')).toBeNull();
  expect(screen.getByText('Not finished')).toBeTruthy();
  fireEvent.click(screen.getAllByText('All books')[2]);
  const dialog = screen.getByRole('dialog', { name: 'Not finished' });
  expect(within(dialog).getAllByText('In progress').length).toBeGreaterThan(0);
  expect(within(dialog).queryByText('Complete')).toBeNull();
});

it.each(['active', 'wanted'])('returns to the last page when %s books disappear', async (kind) => {
  let deleted = false;
  mocks.query.mockImplementation((query: string, options: any) => {
    if (query === 'shelves') return { data: shelves, loading: false };
    const second = options.variables.skip === 10;
    if (second) deleted = true;
    const book = { id: 'remaining', title: 'Remaining book', imageDataBase64: null };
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
  fireEvent.click(screen.getAllByText('All books')[kind === 'wanted' ? 2 : 0]);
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
              items: [{ book: { id: 'a', title: 'Book', imageDataBase64: null } }],
            },
          },
    loading: false,
  }));
  const view = render(
    <MemoryRouter>
      <ProfileBooks userId="first" />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getAllByText('All books')[0]);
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
          items: deleted ? [] : [{ book: { id: 'a', title: 'Book', imageDataBase64: null } }],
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
  fireEvent.click(screen.getAllByText('All books')[0]);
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
  fireEvent.click(screen.getAllByText('All books')[0]);
  fireEvent.click(within(screen.getByRole('dialog')).getByText('Next page'));
  fireEvent.click(screen.getAllByText('All books')[2]);
  expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(0);
});
