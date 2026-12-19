// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from 'app/language';
import { store } from 'store/redux-store';
import { clearActiveBookFilter, updateActiveBookPageNumber } from 'store';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('components/diary/DiaryPanel', () => ({ default: () => null }));
vi.mock('components/shelves/ShelfTabs', () => ({
  default: ({ onChange }: any) => (
    <>
      <button onClick={() => onChange('All')}>Все</button>
      <button onClick={() => onChange('Reading')}>Читаю</button>
      <button onClick={() => onChange('Want to read')}>Буду читать</button>
      <button onClick={() => onChange('shelf-id')}>Лето</button>
    </>
  ),
}));
vi.mock('api', () => ({ SERVER_ADDRESS: '' }));
vi.mock('@apollo/client', () => ({ useLazyQuery: () => [mocks.get] }));
vi.mock('query', () => ({ GET_ACTIVE_BOOKS: {}, Order: { ASC: 'ASC', DESC: 'DESC' } }));
vi.mock('commonComponents', () => ({ CustomSpin: () => <div>Loading</div> }));
vi.mock('./filter', () => ({ default: () => null }));
vi.mock('./pagination', () => ({ default: () => null }));
vi.mock('./WantedBooks', () => ({
  default: () => <div>Wanted list</div>,
  PlannedBook: ({ book }: any) => <div>{book.title}</div>,
}));
vi.mock('./item', () => ({
  default: ({ activeBook, refreshBooks }: any) => (
    <button onClick={() => refreshBooks(activeBook.id)}>Remove {activeBook.id}</button>
  ),
}));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;

  return {
    Row: Box,
    Space: Box,
    Empty: ({ description }: any) => <div>{description}</div>,
    Button: Box,
    Typography: { Title: Box, Paragraph: Box },
  };
});
it('refreshes the reading filter after a book is finished', async () => {
  mocks.get
    .mockResolvedValueOnce({ data: { activeBooks: { items: [{ id: 'book' }], totalCount: 1 } } })
    .mockResolvedValueOnce({ data: { activeBooks: { items: [{ id: 'book' }], totalCount: 1 } } })
    .mockResolvedValueOnce({ data: { activeBooks: { items: [], totalCount: 0 } } });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AllActiveBooks />
      </MemoryRouter>
    </Provider>,
  );
  await screen.findByText('Remove book');
  fireEvent.click(screen.getByText('Читаю'));
  await screen.findByText('Remove book');
  fireEvent.focus(window);
  expect(await screen.findByText('Вы пока ничего не читаете')).toBeTruthy();
  expect(mocks.get.mock.calls.at(-1)?.[0].variables.withFullRead).toBe(false);
  expect(store.getState().activeBooks.allActiveBooksPage.totalCount).toBe(0);
});
import AllActiveBooks from './index';

it('renders one ad for a single active book', async () => {
  mocks.get.mockResolvedValue({
    data: { activeBooks: { items: [{ id: 'book' }], totalCount: 1 } },
  });
  const { container } = render(
    <Provider store={store}>
      <MemoryRouter>
        <AllActiveBooks />
      </MemoryRouter>
    </Provider>,
  );
  await screen.findByText('Remove book');
  expect(container.querySelector('#yandex_rtb_R-A-20647493-2')).toBeTruthy();
});

it('stacks the second ad after the first for three active books', async () => {
  mocks.get.mockResolvedValue({
    data: { activeBooks: { items: [{ id: '1' }, { id: '2' }, { id: '3' }], totalCount: 3 } },
  });
  const { container } = render(
    <Provider store={store}>
      <MemoryRouter>
        <AllActiveBooks />
      </MemoryRouter>
    </Provider>,
  );
  await screen.findByText('Remove 3');
  const ad = container.querySelector('#yandex_rtb_R-A-20647493-2')!;
  expect(ad.nextElementSibling?.id).toBe('yandex_rtb_R-A-20647493-12');
});

it('keeps the same ad when the active books refresh', async () => {
  mocks.get.mockResolvedValue({
    data: { activeBooks: { items: [{ id: 'book' }], totalCount: 1 } },
  });
  const { container } = render(
    <Provider store={store}>
      <MemoryRouter>
        <AllActiveBooks />
      </MemoryRouter>
    </Provider>,
  );
  await screen.findByText('Remove book');
  const ad = container.querySelector('#yandex_rtb_R-A-20647493-2');
  fireEvent.focus(window);
  expect(container.querySelector('#yandex_rtb_R-A-20647493-2')).toBe(ad);
  await vi.waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
  expect(container.querySelector('#yandex_rtb_R-A-20647493-2')).toBe(ad);
});

it('opens wanted books even while the active books request is pending', async () => {
  mocks.get.mockReturnValue(new Promise(() => {}));
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AllActiveBooks />
      </MemoryRouter>
    </Provider>,
  );
  fireEvent.click(screen.getByText('Буду читать'));
  expect(screen.getByText('Wanted list')).toBeTruthy();
  expect(screen.getByText('Все')).toBeTruthy();
  fireEvent.focus(window);
  expect(mocks.get).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Все'));
  expect(screen.getByText('Loading')).toBeTruthy();
  expect(mocks.get).toHaveBeenCalledTimes(2);
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  store.dispatch(clearActiveBookFilter());
});

it('returns to the last existing page after deleting its final book', async () => {
  store.dispatch(updateActiveBookPageNumber(2));
  mocks.get
    .mockResolvedValueOnce({ data: { activeBooks: { items: [{ id: 'last' }], totalCount: 41 } } })
    .mockResolvedValueOnce({ data: { activeBooks: { items: [], totalCount: 40 } } })
    .mockResolvedValueOnce({
      data: { activeBooks: { items: [{ id: 'remaining' }], totalCount: 40 } },
    });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AllActiveBooks />
      </MemoryRouter>
    </Provider>,
  );
  fireEvent.click(await screen.findByText('Remove last'));
  expect(await screen.findByText('Remove remaining')).toBeTruthy();
  expect(store.getState().activeBooks.allActiveBooksPage.pageNumber).toBe(1);
  expect(store.getState().activeBooks.allActiveBooksPage.totalCount).toBe(40);
  expect(mocks.get.mock.calls.at(-1)?.[0].variables.skip).toBe(0);
});

it('refreshes books when returning from the reader tab', async () => {
  mocks.get
    .mockResolvedValueOnce({ data: { activeBooks: { items: [{ id: 'before' }], totalCount: 1 } } })
    .mockResolvedValueOnce({ data: { activeBooks: { items: [{ id: 'after' }], totalCount: 1 } } });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AllActiveBooks />
      </MemoryRouter>
    </Provider>,
  );
  await screen.findByText('Remove before');
  fireEvent.focus(window);
  expect(await screen.findByText('Remove after')).toBeTruthy();
});

it('uses the original reading filter value when the labels are Russian', async () => {
  localStorage.setItem('language', 'ru');
  mocks.get.mockResolvedValue({ data: { activeBooks: { items: [], totalCount: 0 } } });
  render(
    <LanguageProvider>
      <Provider store={store}>
        <MemoryRouter>
          <AllActiveBooks />
        </MemoryRouter>
      </Provider>
    </LanguageProvider>,
  );
  fireEvent.click(await screen.findByText('Читаю'));
  await vi.waitFor(() =>
    expect(mocks.get.mock.calls.at(-1)?.[0].variables.withFullRead).toBe(false),
  );
  localStorage.removeItem('language');
  document.documentElement.lang = 'ru';
});

it('shows planned and active books on a personal shelf and refreshes after membership changes', async () => {
  mocks.get.mockResolvedValue({
    data: {
      activeBooks: {
        items: [{ id: 'active' }, { id: null, book: { id: 'wanted', title: 'Запланирована' } }],
        totalCount: 2,
      },
    },
  });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AllActiveBooks />
      </MemoryRouter>
    </Provider>,
  );
  await screen.findByText('Запланирована');
  fireEvent.click(screen.getByText('Лето'));
  await screen.findByText('Remove active');
  expect(mocks.get.mock.calls.at(-1)?.[0].variables.shelfId).toBe('shelf-id');
  fireEvent(window, new Event('shelves-updated'));
  await vi.waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(3));
});
