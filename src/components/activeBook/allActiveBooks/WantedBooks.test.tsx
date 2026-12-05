// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({ create: vi.fn(), completed: vi.fn(), refetch: vi.fn() }));
vi.mock('components/reader/api', () => ({ readerApi: mocks }));
vi.mock('@apollo/client', async (original) => ({
  ...await original<typeof import('@apollo/client')>(),
  useQuery: () => ({ data: { wantedBooks: { totalCount: 1, items: [{ id: 'book', title: 'Planned book', imageDataBase64: 'cover' }] } }, loading: false, refetch: mocks.refetch }),
}));
vi.mock('store', () => ({ userSelectors: { curUser: 'user', isAuthenticated: 'auth' }, useAppSelector: (key: string) => key === 'auth' ? true : { id: 'reader' } }));
import { instanceAxios } from 'api';
import WantedBooks from './WantedBooks';
window.matchMedia = vi.fn().mockReturnValue({ matches: false, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
mocks.refetch.mockResolvedValue({});

it('shows a book cover and heading that link to the book page', () => {
  render(<MemoryRouter><WantedBooks /></MemoryRouter>);
  const cover = screen.getByRole('img', { name: 'Planned book' });
  const heading = screen.getByRole('heading', { level: 4, name: 'Planned book' });
  expect(cover.closest('a')?.getAttribute('href')).toBe('/book?bookId=book');
  expect(heading.closest('a')?.getAttribute('href')).toBe('/book?bookId=book');
});


it('moves a wanted book to read using the existing add-book dialog', async () => {
  mocks.completed.mockResolvedValue({ activeBookId: 'active' });
  const save = vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
  render(<MemoryRouter><WantedBooks /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Started reading' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Already read' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add book' }));
  expect(await screen.findByText('Book added as read.')).toBeTruthy();
  expect(mocks.completed).toHaveBeenCalledWith('book');
  fireEvent.click(screen.getByText('Close'));
  await waitFor(() => expect(save).toHaveBeenCalledWith('/user/wanted-books/book', false, { headers: { 'Content-Type': 'application/json' } }));
  await waitFor(() => expect(mocks.refetch).toHaveBeenCalled());
  save.mockRestore();
});


it('keeps the bookmark if adding the book fails or is cancelled', async () => {
  mocks.completed.mockClear().mockRejectedValueOnce(new Error('offline'));
  const save = vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
  render(<MemoryRouter><WantedBooks /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Started reading' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Already read' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add book' }));
  expect(await screen.findByText('Could not add the book. Try again.')).toBeTruthy();
  fireEvent.click(screen.getByText('Cancel'));
  expect(save).not.toHaveBeenCalled();
});

it('retries removing the bookmark when the first removal fails', async () => {
  mocks.completed.mockClear().mockResolvedValueOnce({ activeBookId: 'active' });
  const save = vi.spyOn(instanceAxios, 'put').mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ status: 204 });
  render(<MemoryRouter><WantedBooks /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Started reading' }));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Already read' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add book' }));
  await screen.findByText('Book added as read.');
  fireEvent.click(screen.getByText('Close'));
  fireEvent.click(await screen.findByRole('button', { name: 'Retry moving book' }));
  await waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  expect(mocks.completed).toHaveBeenCalledTimes(1);
});


it('moves a wanted book to reading after uploading its file', async () => {
  mocks.create.mockClear().mockResolvedValueOnce({ activeBookId: 'active' });
  const save = vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
  render(<MemoryRouter><WantedBooks /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Started reading' }));
  const file = new File(['book'], 'book.epub');
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
  expect(await screen.findByText('book.epub')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Add book' }));
  await screen.findByText('File uploaded successfully.');
  expect(mocks.create).toHaveBeenCalledWith('book', file);
  fireEvent.click(screen.getByText('Close'));
  await waitFor(() => expect(save).toHaveBeenCalledWith('/user/wanted-books/book', false, { headers: { 'Content-Type': 'application/json' } }));
});
