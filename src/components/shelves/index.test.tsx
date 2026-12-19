// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { translate } from 'app/language';
import { ShelfButton } from './index';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock('api', () => ({ instanceAxios: api }));
window.matchMedia = vi.fn().mockReturnValue({
  matches: false,
  addListener: vi.fn(),
  removeListener: vi.fn(),
});
const summer = { id: 'a', name: 'Summer', count: 1, containsBook: true, isPublic: false };
const winter = { id: 'b', name: 'Winter', count: 0, containsBook: false, isPublic: true };
const winterLabel = winter.name + ' ' + translate('Public shelf');

afterEach(() => {
  cleanup();
  Object.values(api).forEach((mock) => mock.mockReset());
});

it('refreshes public shelf labels on focus', async () => {
  api.get
    .mockResolvedValueOnce({ data: [summer] })
    .mockResolvedValueOnce({ data: [{ ...summer, isPublic: true }] });
  render(<ShelfButton bookId="book" />);
  fireEvent.click(screen.getByRole('button', { name: translate('Choose shelves') }));
  await screen.findByRole('checkbox', { name: summer.name });
  fireEvent(window, new Event('focus'));
  await screen.findByRole('checkbox', { name: summer.name + ' ' + translate('Public shelf') });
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
  expect(checkbox(winterLabel).checked).toBe(false);

  shelves = [summer, { ...winter, containsBook: true, count: 1 }];
  fireEvent.click(checkbox(winterLabel));
  await waitFor(() => expect(checkbox(winterLabel).checked).toBe(true));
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
  expect(checkbox(winterLabel).checked).toBe(true);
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
  expect(api.post).toHaveBeenCalledWith('/shelves', {
    name: 'Summer',
    bookId: 'book',
    isPublic: false,
  });
});

it('publishes the new shelf with the book and resets visibility for the next shelf', async () => {
  api.get
    .mockResolvedValueOnce({ data: [] })
    .mockResolvedValue({ data: [{ ...winter, containsBook: true }] });
  render(<ShelfButton bookId="book" />);
  fireEvent.click(screen.getByRole('button', { name: translate('Choose shelves') }));
  const visibility = await screen.findByRole('switch', {
    name: translate('Show shelf on my profile'),
  });
  fireEvent.change(screen.getByLabelText(translate('Shelf name')), { target: { value: 'Winter' } });
  fireEvent.click(visibility);
  fireEvent.click(screen.getByRole('button', { name: translate('Create and add') }));
  await screen.findByRole('checkbox', { name: winterLabel });
  expect(api.post).toHaveBeenCalledWith('/shelves', {
    name: 'Winter',
    bookId: 'book',
    isPublic: true,
  });
  expect(visibility.getAttribute('aria-checked')).toBe('false');
});

it('retries loading, keeps existing shelves and stops offering creation at ten', async () => {
  api.get.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({
    data: Array.from({ length: 10 }, (_, i) => ({
      ...summer,
      id: String(i),
      name: 'Shelf ' + i,
    })),
  });
  render(<ShelfButton bookId="book" />);
  fireEvent.click(screen.getByRole('button', { name: translate('Choose shelves') }));
  fireEvent.click(await screen.findByRole('button', { name: translate('Try again') }));
  expect(await screen.findAllByRole('checkbox')).toHaveLength(10);
  expect(screen.queryByLabelText(translate('Shelf name'))).toBeNull();
});

it('waits for a pending change before closing and refreshing the library', async () => {
  api.get.mockResolvedValue({ data: [winter] });
  let finish!: () => void;
  api.put.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  const refreshed = vi.fn();
  window.addEventListener('shelves-updated', refreshed, { once: true });
  render(<ShelfButton bookId="book" />);
  fireEvent.click(screen.getByRole('button', { name: translate('Choose shelves') }));
  fireEvent.click(await screen.findByRole('checkbox'));
  const close = screen.getByRole<HTMLButtonElement>('button', { name: translate('Close') });
  expect(close.disabled).toBe(true);
  finish();
  await waitFor(() => expect(close.disabled).toBe(false));
  fireEvent.click(close);
  expect(refreshed).toHaveBeenCalledOnce();
});
