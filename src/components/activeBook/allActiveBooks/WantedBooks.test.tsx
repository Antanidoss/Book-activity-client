// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({ query: vi.fn(), user: { id: 'reader' } }));
vi.mock('@apollo/client', async (original) => ({
  ...await original<typeof import('@apollo/client')>(),
  useQuery: (...args: unknown[]) => mocks.query(...args),
}));
vi.mock('store', () => ({ userSelectors: { curUser: 'user' }, useAppSelector: () => mocks.user }));
import WantedBooks from './WantedBooks';
window.matchMedia = vi.fn().mockReturnValue({ matches: false, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() });
afterEach(() => { cleanup(); mocks.query.mockReset(); mocks.user = { id: 'reader' }; });

it('shows a book cover and heading that link to the book page', () => {
  mocks.query.mockReturnValue({ data: { wantedBooks: { totalCount: 1, items: [{ id: 'book', title: 'Planned book', imageDataBase64: 'cover' }] } }, loading: false });
  render(<MemoryRouter><WantedBooks /></MemoryRouter>);
  const cover = screen.getByRole('img', { name: 'Planned book' });
  const heading = screen.getByRole('heading', { level: 4, name: 'Planned book' });
  expect(cover.closest('a')?.getAttribute('href')).toBe('/book?bookId=book');
  expect(heading.closest('a')?.getAttribute('href')).toBe('/book?bookId=book');
});

it('returns to the last available page when books disappear elsewhere', async () => {
  let afterDeletion = false;
  mocks.query.mockImplementation((_query, options) => {
    const secondPage = options.variables.skip === 10;
    if (secondPage) afterDeletion = true;
    const items = secondPage ? [] : [{ id: 'book', title: 'Remaining book', imageDataBase64: 'cover' }];
    return { data: { wantedBooks: { totalCount: afterDeletion ? 10 : 11, items } }, loading: false };
  });
  render(<MemoryRouter><WantedBooks /></MemoryRouter>);
  fireEvent.click(screen.getByTitle('2'));
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Remaining book' })).toBeTruthy());
  expect(screen.queryByText('You have no books yet')).toBeNull();
});

it('returns to page one and shows an empty list when all books disappear', async () => {
  let afterDeletion = false;
  mocks.query.mockImplementation((_query, options) => {
    if (options.variables.skip === 10) afterDeletion = true;
    return { data: { wantedBooks: { totalCount: afterDeletion ? 0 : 11, items: afterDeletion ? [] : [{ id: 'book', title: 'Book', imageDataBase64: '' }] } }, loading: false };
  });
  render(<MemoryRouter><WantedBooks /></MemoryRouter>);
  fireEvent.click(screen.getByTitle('2'));
  await waitFor(() => expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(0));
  expect(screen.getByText('You have no books yet')).toBeTruthy();
});

it('jumps to the last remaining page after several pages disappear', async () => {
  let afterDeletion = false;
  mocks.query.mockImplementation((_query, options) => {
    if (options.variables.skip === 30) afterDeletion = true;
    const items = options.variables.skip === 30 ? [] : [{ id: 'book', title: 'Remaining book', imageDataBase64: '' }];
    return { data: { wantedBooks: { totalCount: afterDeletion ? 11 : 31, items } }, loading: false };
  });
  render(<MemoryRouter><WantedBooks /></MemoryRouter>);
  fireEvent.click(screen.getByTitle('4'));
  await waitFor(() => expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(10));
  expect(screen.getByRole('heading', { name: 'Remaining book' })).toBeTruthy();
});

it('starts on the first page when the current user changes', async () => {
  mocks.query.mockImplementation((_query, options) => ({ data: { wantedBooks: { totalCount: options.variables.userId === 'reader' ? 31 : 11, items: [{ id: 'book', title: 'Book', imageDataBase64: '' }] } }, loading: false }));
  const view = render(<MemoryRouter><WantedBooks /></MemoryRouter>);
  fireEvent.click(screen.getByTitle('4'));
  expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(30);
  mocks.user = { id: 'another' };
  view.rerender(<MemoryRouter><WantedBooks /></MemoryRouter>);
  await waitFor(() => expect(mocks.query.mock.calls.at(-1)?.[1].variables).toMatchObject({ userId: 'another', skip: 0 }));
});
