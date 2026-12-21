// @vitest-environment jsdom
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import books, { updateBookFilter, updateBookPageNumber } from 'store/books/slice';
import AllBooks from './index';
import users from 'store/users/slice';

const { getBooks } = vi.hoisted(() => ({ getBooks: vi.fn() }));
vi.mock('@apollo/client', async (original) => ({
  ...(await original<typeof import('@apollo/client')>()),
  useLazyQuery: () => [getBooks],
}));
window.matchMedia = vi.fn().mockReturnValue({
  matches: true,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
});
afterEach(cleanup);

it('submits an ISBN from the catalogue search and returns to page one', async () => {
  const store = configureStore({ reducer: { books, users } });
  store.dispatch(updateBookPageNumber(2));
  getBooks.mockResolvedValue({ data: { books: { items: [], totalCount: 80 } } });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AllBooks />
      </MemoryRouter>
    </Provider>,
  );
  const input = screen.getByLabelText('Поиск книг по названию, автору или ISBN');
  fireEvent.change(input, { target: { value: '978-0-306-40615-7' } });
  fireEvent.click(screen.getByRole('button', { name: 'Поиск' }));
  await waitFor(() =>
    expect(getBooks).toHaveBeenLastCalledWith({
      variables: expect.objectContaining({ search: '978-0-306-40615-7', skip: 0 }),
    }),
  );
});

it('sorts from page one and applies a keyboard-selected rating range to the same search', async () => {
  const store = configureStore({ reducer: { books, users } });
  store.dispatch(
    updateBookFilter({
      categories: [],
      bookTitle: 'Dune',
      averageRatingFrom: 1,
      averageRatingTo: 5,
    }),
  );
  store.dispatch(updateBookPageNumber(2));
  getBooks.mockResolvedValue({ data: { books: { items: [], totalCount: 80 } } });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AllBooks />
      </MemoryRouter>
    </Provider>,
  );
  const expectQuery = (variables: Record<string, unknown>) =>
    waitFor(() =>
      expect(getBooks).toHaveBeenLastCalledWith({ variables: expect.objectContaining(variables) }),
    );

  await expectQuery({ skip: 40, take: 40, sort: 'NEWEST' });
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Сортировка' }));
  fireEvent.click(await screen.findByText('По популярности'));
  await expectQuery({ skip: 0, sort: 'POPULAR', ratingRange: { from: 1, to: 5 } });

  fireEvent.click(screen.getByRole('button', { name: 'Рейтинг' }));
  const min = await screen.findByRole('slider', { name: 'Минимальный рейтинг' });
  const max = screen.getByRole('slider', { name: 'Максимальный рейтинг' });
  expect(min.getAttribute('aria-valuenow')).toBe('1');
  fireEvent.keyDown(min, { key: 'ArrowRight', keyCode: 39 });
  fireEvent.keyUp(min, { key: 'ArrowRight', keyCode: 39 });
  fireEvent.keyDown(max, { key: 'ArrowLeft', keyCode: 37 });
  fireEvent.keyUp(max, { key: 'ArrowLeft', keyCode: 37 });

  await expectQuery({ sort: 'POPULAR', ratingRange: { from: 1.5, to: 4.5 } });
  fireEvent.click(screen.getByRole('button', { name: '4,5+' }));
  await expectQuery({ sort: 'POPULAR', ratingRange: { from: 4.5, to: 5 }, search: 'Dune' });
  expect(store.getState().books.allBooksPage.bookFilter.bookTitle).toBe('Dune');
  fireEvent.click(await screen.findByRole('button', { name: 'Рейтинг: 4,5–5 ×' }));
  await expectQuery({ sort: 'POPULAR', ratingRange: { from: 0, to: 5 } });
});
