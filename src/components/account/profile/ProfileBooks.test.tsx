// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
vi.mock('query', () => ({ GET_PROFILE_SHELVES: 'shelves', GET_PROFILE_ACTIVE_BOOKS: 'active', GET_WANTED_BOOKS: 'wanted' }));
vi.mock('@apollo/client', async (importOriginal) => ({ ...(await importOriginal<typeof import('@apollo/client')>()), useQuery: (query: string) => ({ data: query === 'shelves' ? {
  reading: { totalCount: 1, items: [{ book: { id: 'a', title: 'In progress', imageDataBase64: null } }] },
  finished: { totalCount: 1, items: [{ book: { id: 'b', title: 'Complete', imageDataBase64: null } }] },
  wanted: { totalCount: 1, items: [{ id: 'c', title: 'Planned', imageDataBase64: null }] },
} : { activeBooks: { totalCount: 1, items: [{ book: { id: 'a', title: 'In progress', imageDataBase64: null } }] } }, loading: false }) }));
vi.mock('antd', () => ({
  Spin: () => null, Pagination: () => null,
  Button: ({ children, onClick, ...props }: any) => <button onClick={onClick} aria-label={props['aria-label']}>{children}</button>,
  Modal: ({ open, title, children }: any) => open ? <div role="dialog" aria-label={title}>{children}</div> : null,
}));
import ProfileBooks from './ProfileBooks';
afterEach(cleanup);
it('shows reading, read and wanted books and moves to unfinished books', () => {
  render(<MemoryRouter><ProfileBooks userId="user" /></MemoryRouter>);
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
