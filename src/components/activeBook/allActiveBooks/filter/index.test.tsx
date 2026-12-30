// @vitest-environment jsdom
import { configureStore } from '@reduxjs/toolkit';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { afterEach, expect, it, vi } from 'vitest';
import activeBooks, {
  clearActiveBookFilter,
  updateActiveBookPageNumber,
} from 'store/activeBooks/slice';
import ActiveBookFilter from './index';
import users from 'store/users/slice';
import { MemoryRouter } from 'react-router-dom';

const preview = vi.hoisted(() => vi.fn());
vi.mock('@apollo/client', async (original) => ({
  ...(await original<typeof import('@apollo/client')>()),
  useQuery: preview,
}));

window.matchMedia = vi.fn().mockReturnValue({
  matches: true,
  addListener: vi.fn(),
  removeListener: vi.fn(),
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it('keeps word boundaries while typing and cancels pending searches on reset', () => {
  vi.useFakeTimers();
  preview.mockReturnValue({
    data: {
      books: {
        totalCount: 1,
        items: [
          {
            id: 'reading',
            readingFraction: 0.42,
            book: { id: '1', title: 'Война и мир', bookAuthors: [] },
          },
        ],
      },
    },
  });
  const store = configureStore({ reducer: { activeBooks, users } });
  store.dispatch(updateActiveBookPageNumber(2));
  render(
    <Provider store={store}>
      <MemoryRouter>
        <ActiveBookFilter status="Reading" />
      </MemoryRouter>
    </Provider>,
  );
  const input = screen.getByRole('searchbox', { name: 'Название книги' }) as HTMLInputElement;
  const page = () => store.getState().activeBooks.allActiveBooksPage;
  fireEvent.change(input, { target: { value: 'Война ' } });
  act(() => vi.advanceTimersByTime(299));
  expect(page().pageNumber).toBe(2);
  expect(preview).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(preview.mock.lastCall![1].variables).toMatchObject({
    withFullRead: false,
    title: 'Война',
    take: 4,
  });
  expect(screen.getByText('42%')).toBeTruthy();
  expect(page().pageNumber).toBe(2);
  expect(input.value).toBe('Война ');
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(screen.queryByText('42%')).toBeNull();
  fireEvent.keyDown(input, { key: 'Enter', code: 'Enter', keyCode: 13 });
  expect(page().pageNumber).toBe(1);
  expect(page().activeBookFilter.bookTitle).toBe('Война');
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Война и мир' } });
  act(() => store.dispatch(clearActiveBookFilter()));
  act(() => vi.advanceTimersByTime(300));
  expect((screen.getByRole('searchbox') as HTMLInputElement).value).toBe('');
  expect(page().activeBookFilter.bookTitle).toBeUndefined();
});
