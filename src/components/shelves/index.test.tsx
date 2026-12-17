// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { translate } from 'app/language';
import { ShelfButton } from './index';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock('api', () => ({ instanceAxios: api }));
window.matchMedia = vi.fn().mockReturnValue({
  matches: false,
  addListener: vi.fn(),
  removeListener: vi.fn(),
});
const summer = { id: 'a', name: 'Summer', count: 1, containsBook: true };
const winter = { id: 'b', name: 'Winter', count: 0, containsBook: false };

afterEach(() => {
  cleanup();
  Object.values(api).forEach((mock) => mock.mockReset());
});

it('assigns an unread catalog book to several shelves and keeps checks on failure', async () => {
  let shelves = [summer, winter];
  api.get.mockImplementation(async () => ({ data: shelves }));
  render(<ShelfButton bookId="book" />);
  expect(api.get).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: translate('Choose shelves') }));
  const checkbox = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });
  await screen.findByRole('checkbox', { name: summer.name });
  expect(api.get).toHaveBeenCalledWith('/shelves?bookId=book');
  expect(checkbox(summer.name).checked).toBe(true);
  expect(checkbox(winter.name).checked).toBe(false);

  shelves = [summer, { ...winter, containsBook: true, count: 1 }];
  fireEvent.click(checkbox(winter.name));
  await waitFor(() => expect(checkbox(winter.name).checked).toBe(true));
  expect(api.put).toHaveBeenCalledWith('/shelves/b/books/book');
  expect(checkbox(summer.name).checked).toBe(true);
  api.delete.mockRejectedValueOnce(new Error('offline'));
  fireEvent.click(checkbox(summer.name));
  await waitFor(() => expect(checkbox(summer.name).disabled).toBe(false));
  expect(checkbox(summer.name).checked).toBe(true);
  shelves = [{ ...summer, containsBook: false, count: 0 }, shelves[1]];
  fireEvent.click(checkbox(summer.name));
  await waitFor(() => expect(checkbox(summer.name).checked).toBe(false));
  expect(api.delete).toHaveBeenCalledWith('/shelves/a/books/book');
  expect(checkbox(winter.name).checked).toBe(true);
});

it('creates a shelf for the current book, trims its name and rejects whitespace', async () => {
  api.get.mockResolvedValueOnce({ data: [] }).mockResolvedValue({ data: [summer] });
  render(<ShelfButton bookId="book" />);
  fireEvent.click(screen.getByRole('button', { name: translate('Choose shelves') }));
  const name = await screen.findByLabelText(translate('Shelf name'));
  const create = screen.getByRole<HTMLButtonElement>('button', {
    name: translate('Create and add'),
  });
  fireEvent.change(name, { target: { value: '   ' } });
  expect(create.disabled).toBe(true);
  fireEvent.change(name, { target: { value: ' Summer ' } });
  fireEvent.click(create);
  await screen.findByRole('checkbox', { name: summer.name });
  expect(api.post).toHaveBeenCalledWith('/shelves', { name: 'Summer', bookId: 'book' });
});

it('retries loading, opens a shelf and asks before deleting it', async () => {
  api.get
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: [summer] })
    .mockResolvedValueOnce({ data: [{ id: 'book', title: 'A book' }] })
    .mockResolvedValue({ data: [] });
  render(
    <MemoryRouter>
      <ShelfButton />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: translate('My shelves') }));
  fireEvent.click(await screen.findByRole('button', { name: translate('Try again') }));
  fireEvent.click(await screen.findByRole('button', { name: /Summer/ }));
  const book = await screen.findByRole('link', { name: 'A book' });
  expect(book.getAttribute('href')).toBe('/book?bookId=book');
  expect(api.get).toHaveBeenCalledWith('/shelves/a/books?skip=0');
  fireEvent.click(screen.getByRole('button', { name: translate('Delete shelf') }));
  expect(api.delete).not.toHaveBeenCalled();
  expect(await screen.findByText(translate('Delete shelf?'))).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: translate('Delete') }));
  await waitFor(() => expect(screen.queryByRole('link', { name: 'A book' })).toBeNull());
  expect(api.delete).toHaveBeenCalledWith('/shelves/a');
});

it('stays on the current page when a book is removed and the page still has books', async () => {
  api.get
    .mockResolvedValueOnce({ data: [{ ...summer, count: 42 }] })
    .mockResolvedValueOnce({ data: [{ id: '1', title: 'First' }] })
    .mockResolvedValueOnce({
      data: [
        { id: '41', title: 'Next' },
        { id: '42', title: 'Last' },
      ],
    })
    .mockResolvedValueOnce({ data: [{ ...summer, count: 41 }] })
    .mockResolvedValueOnce({ data: [{ id: '42', title: 'Last' }] });
  render(
    <MemoryRouter>
      <ShelfButton />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: translate('My shelves') }));
  fireEvent.click(await screen.findByRole('button', { name: /Summer/ }));
  fireEvent.click(await screen.findByTitle('2'));
  await screen.findByRole('link', { name: 'Next' });
  fireEvent.click(screen.getAllByRole('button', { name: translate('Remove from shelf') })[0]);
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(5));
  expect(api.delete).toHaveBeenCalledWith('/shelves/a/books/41');
  expect(api.get).toHaveBeenLastCalledWith('/shelves/a/books?skip=40');
  expect(await screen.findByRole('link', { name: 'Last' })).toBeTruthy();
});
