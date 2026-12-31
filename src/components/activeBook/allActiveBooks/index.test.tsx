// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useEffect } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { LanguageProvider } from 'app/language';
import { store } from 'store/redux-store';
import { clearActiveBookFilter, updateActiveBookPageNumber } from 'store';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('components/diary/DiaryPanel', () => ({
  default: ({ version, activeBookIds }: any) => (
    <div>
      Diary {version} · {activeBookIds?.join(',')}
    </div>
  ),
}));
vi.mock('components/shelves/ShelfTabs', () => ({
  default: function ShelfTabs({ onChange, version, value }: any) {
    useEffect(() => {
      if (!value) onChange('All');
    }, [value, onChange]);

    return (
      <>
        <div>Shelves {version}</div>
        <button onClick={() => onChange('All')}>Все</button>
        <button onClick={() => onChange('Reading')}>Читаю</button>
        <button onClick={() => onChange('Want to read')}>Буду читать</button>
        <button onClick={() => onChange('shelf-id')}>Лето</button>
      </>
    );
  },
}));
vi.mock('api', () => ({ SERVER_ADDRESS: '' }));
vi.mock('@apollo/client', () => ({ useLazyQuery: () => [mocks.get] }));
vi.mock('query', () => ({ GET_ACTIVE_BOOKS: {} }));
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
    .mockResolvedValueOnce({
      data: { activeBooks: { items: [{ id: 'book', hasFile: false }], totalCount: 1 } },
    })
    .mockResolvedValueOnce({
      data: { activeBooks: { items: [{ id: 'book', hasFile: false }], totalCount: 1 } },
    })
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
  fireEvent(window, new Event('reading-updated'));
  expect(await screen.findByText('Вы пока ничего не читаете')).toBeTruthy();
  expect(mocks.get.mock.calls.at(-1)?.[0].variables.withFullRead).toBe(false);
  expect(store.getState().activeBooks.allActiveBooksPage.totalCount).toBe(0);
});
import AllActiveBooks from './index';

it('omits mobile ads for a single active book', async () => {
  mocks.get.mockResolvedValue({
    data: { activeBooks: { items: [{ id: 'book', hasFile: false }], totalCount: 1 } },
  });
  const { container } = render(
    <Provider store={store}>
      <MemoryRouter>
        <AllActiveBooks />
      </MemoryRouter>
    </Provider>,
  );
  await screen.findByText('Remove book');
  expect(container.querySelector('[id^="yandex_rtb_"]')).toBeNull();
});

it('keeps the same ad when the active books refresh', async () => {
  const items = Array.from({ length: 5 }, (_, id) => ({ id: String(id), hasFile: false }));
  mocks.get.mockResolvedValue({
    data: { activeBooks: { items, totalCount: items.length } },
  });
  const { container } = render(
    <Provider store={store}>
      <MemoryRouter>
        <AllActiveBooks />
      </MemoryRouter>
    </Provider>,
  );
  await screen.findByText('Remove 4');
  const ad = container.querySelector('#yandex_rtb_R-A-20647493-2');
  expect(ad).toBeTruthy();
  fireEvent(window, new Event('reading-updated'));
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
  vi.useFakeTimers();
  try {
    fireEvent.blur(window);
    fireEvent.focus(window);
    expect(screen.getByText('Shelves 0')).toBeTruthy();
    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.getByText('Shelves 1')).toBeTruthy();
    expect(mocks.get).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }

  fireEvent.click(screen.getByText('Все'));
  expect(screen.getByText('Loading')).toBeTruthy();
  expect(mocks.get).toHaveBeenCalledTimes(2);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.resetAllMocks();
  store.dispatch(clearActiveBookFilter());
});

it('returns to the last existing page after deleting its final book', async () => {
  store.dispatch(updateActiveBookPageNumber(2));
  mocks.get
    .mockResolvedValueOnce({
      data: { activeBooks: { items: [{ id: 'last', hasFile: false }], totalCount: 41 } },
    })
    .mockResolvedValueOnce({ data: { activeBooks: { items: [], totalCount: 40 } } })
    .mockResolvedValueOnce({
      data: { activeBooks: { items: [{ id: 'remaining', hasFile: false }], totalCount: 40 } },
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
    .mockResolvedValueOnce({
      data: { activeBooks: { items: [{ id: 'before', hasFile: false }], totalCount: 1 } },
    })
    .mockResolvedValueOnce({
      data: { activeBooks: { items: [{ id: 'after', hasFile: false }], totalCount: 1 } },
    });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AllActiveBooks />
      </MemoryRouter>
    </Provider>,
  );
  await screen.findByText('Remove before');
  fireEvent.focus(window);
  expect(mocks.get).toHaveBeenCalledOnce();
  expect(screen.getByText('Diary 0 · before')).toBeTruthy();
  expect(screen.getByText('Shelves 0')).toBeTruthy();
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 30_000);
  fireEvent.focus(window);
  fireEvent.focus(window);
  expect(await screen.findByText('Remove after')).toBeTruthy();
  expect(mocks.get).toHaveBeenCalledTimes(2);
  expect(screen.getByText('Diary 1 · after')).toBeTruthy();
  expect(screen.getByText('Shelves 1')).toBeTruthy();
});

it('retries failed loads on focus and refreshes only reading data when a session ends', async () => {
  mocks.get.mockRejectedValueOnce(new Error()).mockResolvedValue({
    data: { activeBooks: { items: [{ id: 'book' }], totalCount: 1 } },
  });
  render(
    <Provider store={store}>
      <MemoryRouter>
        <AllActiveBooks />
      </MemoryRouter>
    </Provider>,
  );
  fireEvent.focus(window);
  expect(mocks.get).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(screen.queryByText('Loading')).toBeNull());
  fireEvent.focus(window);
  await screen.findByText('Remove book');
  expect(mocks.get).toHaveBeenCalledTimes(2);
  fireEvent(window, new Event('reading-updated'));
  await vi.waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(3));
  expect(screen.getByText('Diary 1 · book')).toBeTruthy();
  expect(screen.getByText('Shelves 0')).toBeTruthy();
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
        items: [
          { id: 'active', hasFile: false },
          { id: null, hasFile: false, book: { id: 'wanted', title: 'Запланирована' } },
        ],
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
  expect(mocks.get.mock.calls.at(-1)?.[0].variables).toStrictEqual({
    shelfId: 'shelf-id',
    sort: 'UPDATED_DESC',
    title: undefined,
    skip: 0,
    take: 40,
    completed: undefined,
    withFullRead: true,
  });
  fireEvent(window, new Event('shelves-updated'));
  await vi.waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(3));
  expect(screen.getByText('Diary 0 · active')).toBeTruthy();
  expect(screen.getByText('Shelves 1')).toBeTruthy();
});
