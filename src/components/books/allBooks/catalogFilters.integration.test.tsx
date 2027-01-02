// @vitest-environment jsdom
import { configureStore } from '@reduxjs/toolkit';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import books, { updateBookFilter, updateBookAnchor, updateBookTotalCount } from 'store/books/slice';
import AllBooks from './index';
import users from 'store/users/slice';

const { getBooks } = vi.hoisted(() => ({ getBooks: vi.fn() }));
vi.mock('@apollo/client', async (original) => ({
  ...(await original<typeof import('@apollo/client')>()),
  useLazyQuery: () => [getBooks],
  useQuery: (_query: unknown, options: { variables?: { take: number } }) =>
    options?.variables?.take === 4 ? preview(options.variables) : { data: { libraryPicks: [] } },
}));
window.matchMedia = vi.fn().mockReturnValue({
  matches: true,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
});
const preview = vi.fn();
afterEach(cleanup);

it('replaces the previous page with loading cards until the last page arrives', async () => {
  const store = configureStore({ reducer: { books, users } });
  store.dispatch(updateBookTotalCount(1));
  const page = (title: string) => ({
    data: {
      books: {
        totalCount: 42,
        items: [{ id: title, title, bookAuthors: [], isActiveBook: true }],
      },
    },
  });
  let finish!: (result: ReturnType<typeof page>) => void;
  getBooks.mockResolvedValueOnce(page('Dune')).mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const { container } = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/books?view=all']}>
        <AllBooks />
      </MemoryRouter>
    </Provider>,
  );
  expect(screen.getByRole('status', { name: 'Загрузка книг' }).children).toHaveLength(40);
  expect(container.querySelector('[id^="yandex_rtb_"]')).toBeNull();
  await screen.findByText('Dune');
  fireEvent.click(screen.getByTitle('2'));
  expect(getBooks.mock.lastCall![0].variables.skip).toBe(40);
  expect(screen.queryByText('Dune')).toBeNull();
  expect(screen.getByRole('status', { name: 'Загрузка книг' }).children).toHaveLength(2);
  expect(container.querySelector('.ant-spin')).toBeNull();
  expect(screen.getByTitle('1')).toBeTruthy();

  finish(page('Solaris'));
  await screen.findByText('Solaris');
  expect(screen.queryByRole('status', { name: 'Загрузка книг' })).toBeNull();
});

it('previews matching books without changing the current query until Show all', async () => {
  const store = configureStore({ reducer: { books, users } });
  store.dispatch(updateBookFilter({ categories: [], averageRatingFrom: 3, averageRatingTo: 5 }));
  getBooks.mockClear().mockResolvedValue({ data: { books: { items: [], totalCount: 55 } } });
  preview.mockReturnValue({
    data: {
      books: {
        totalCount: 9,
        items: [
          {
            id: 'a',
            title: 'Dune',
            bookAuthors: [{ author: { firstName: 'Frank', surname: 'Herbert' } }],
          },
        ],
      },
    },
  });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/books?tag=Space']}>
        <AllBooks />
      </MemoryRouter>
    </Provider>,
  );
  await screen.findByText('Нет книг по выбранным фильтрам');
  const input = screen.getByRole('searchbox');
  fireEvent.change(input, { target: { value: '  Frank ' } });
  const all = await screen.findByRole('button', { name: 'Показать все (9)' });
  expect(preview).toHaveBeenCalledWith(
    expect.objectContaining({
      skip: 0,
      take: 4,
      search: 'Frank',
      tags: ['Space'],
      ratingRange: { from: 3, to: 5 },
    }),
  );
  expect(screen.getByRole('link', { name: /Dune/ }).getAttribute('href')).toBe('/book?bookId=a');
  expect(getBooks.mock.lastCall![0].variables.search).toBeUndefined();
  fireEvent.click(all);
  await waitFor(() =>
    expect(getBooks.mock.lastCall![0].variables).toMatchObject({
      skip: 0,
      take: 40,
      search: 'Frank',
      tags: ['Space'],
    }),
  );
  expect(screen.queryByText('Показать все (9)')).toBeNull();
});

it('applies a URL tag on page one and removes only that filter from an empty result', async () => {
  const store = configureStore({ reducer: { books, users } });
  store.dispatch(
    updateBookFilter({
      categories: [{ value: 'fiction', label: 'Проза' }],
      bookTitle: 'Dune',
      averageRatingFrom: 4,
      averageRatingTo: 5,
    }),
  );
  store.dispatch(updateBookAnchor(80));
  getBooks.mockClear().mockResolvedValue({ data: { books: { items: [], totalCount: 0 } } });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/books?tag=Наука+%26+техника']}>
        <AllBooks />
      </MemoryRouter>
    </Provider>,
  );
  await screen.findByText('Нет книг по выбранным фильтрам');
  const expected = { skip: 0, search: 'Dune', ratingRange: { from: 4, to: 5 } };
  expect(getBooks.mock.calls[0][0].variables).toMatchObject({
    ...expected,
    tags: ['Наука & техника'],
  });
  fireEvent.click(screen.getByRole('button', { name: /Наука & техника/ }));
  await waitFor(() => expect(screen.queryByRole('button', { name: /Наука & техника/ })).toBeNull());
  const variables = getBooks.mock.lastCall![0].variables;
  expect(variables).toMatchObject(expected);
  expect(variables).not.toHaveProperty('tags');
  expect(screen.getByRole('button', { name: 'Проза ×' })).toBeTruthy();
});

it('submits an ISBN from the catalogue search and returns to page one', async () => {
  const store = configureStore({ reducer: { books, users } });
  store.dispatch(updateBookAnchor(40));
  getBooks.mockResolvedValue({ data: { books: { items: [], totalCount: 80 } } });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AllBooks />
      </MemoryRouter>
    </Provider>,
  );
  const input = screen.getByLabelText('Поиск книг по названию, автору, ISBN или метке');
  fireEvent.change(input, { target: { value: '978-0-306-40615-7' } });
  fireEvent.click(screen.getByRole('button', { name: 'Найти' }));
  await waitFor(() =>
    expect(getBooks).toHaveBeenLastCalledWith({
      variables: expect.objectContaining({ search: '978-0-306-40615-7', skip: 0 }),
    }),
  );
});

it('suggests tags by name and applies multiple selections from page one', async () => {
  const store = configureStore({ reducer: { books, users } });
  store.dispatch(updateBookAnchor(40));
  getBooks.mockClear().mockImplementation(({ variables }) =>
    Promise.resolve({
      data:
        variables.title !== undefined
          ? { tagSuggestions: ['Маркетинг', 'Разбор кейсов'] }
          : { books: { items: [], totalCount: 80 } },
    }),
  );
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AllBooks />
      </MemoryRouter>
    </Provider>,
  );
  const input = screen.getByRole('combobox', { name: 'Метки' });
  fireEvent.mouseDown(input);
  fireEvent.change(input, { target: { value: 'мар' } });
  fireEvent.click(
    await screen.findByText('Маркетинг', { selector: '.ant-select-item-option-content' }),
  );
  expect(getBooks).toHaveBeenCalledWith({ variables: { title: 'мар', take: 20 } });
  fireEvent.click(
    screen.getByText('Разбор кейсов', { selector: '.ant-select-item-option-content' }),
  );
  await waitFor(() =>
    expect(getBooks).toHaveBeenLastCalledWith({
      variables: expect.objectContaining({ tags: ['Маркетинг', 'Разбор кейсов'], skip: 0 }),
    }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Убрать метку «Маркетинг»' }));
  await waitFor(() =>
    expect(getBooks).toHaveBeenLastCalledWith({
      variables: expect.objectContaining({ tags: ['Разбор кейсов'] }),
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
  store.dispatch(updateBookAnchor(40));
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

it('limits the catalog to public editions and clears the restriction on All books', async () => {
  const store = configureStore({ reducer: { books, users } });
  getBooks.mockClear().mockResolvedValue({ data: { books: { items: [], totalCount: 0 } } });
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/books?view=read']}>
        <AllBooks />
      </MemoryRouter>
    </Provider>,
  );
  await waitFor(() =>
    expect(getBooks.mock.lastCall?.[0].variables.filter.publicEditionId).toEqual({ neq: null }),
  );
  fireEvent.click(screen.getByText('Все книги'));
  await waitFor(() =>
    expect(getBooks.mock.lastCall?.[0].variables.filter.publicEditionId).toBeUndefined(),
  );
});
