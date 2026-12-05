// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

vi.mock('@apollo/client', async (original) => ({
  ...await original<typeof import('@apollo/client')>(),
  useQuery: () => ({ data: { wantedBooks: { totalCount: 1, items: [{ id: 'book', title: 'Planned book', imageDataBase64: 'cover' }] } }, loading: false }),
}));
vi.mock('store', () => ({ userSelectors: { curUser: 'user' }, useAppSelector: () => ({ id: 'reader' }) }));
import WantedBooks from './WantedBooks';
window.matchMedia = vi.fn().mockReturnValue({ matches: false, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() });
afterEach(cleanup);

it('shows a book cover and heading that link to the book page', () => {
  render(<MemoryRouter><WantedBooks /></MemoryRouter>);
  const cover = screen.getByRole('img', { name: 'Planned book' });
  const heading = screen.getByRole('heading', { level: 4, name: 'Planned book' });
  expect(cover.closest('a')?.getAttribute('href')).toBe('/book?bookId=book');
  expect(heading.closest('a')?.getAttribute('href')).toBe('/book?bookId=book');
});
