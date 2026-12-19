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
  const store = configureStore({ reducer: { activeBooks } });
  store.dispatch(updateActiveBookPageNumber(2));
  render(
    <Provider store={store}>
      <ActiveBookFilter />
    </Provider>,
  );
  const input = screen.getByRole('searchbox', { name: 'Название книги' }) as HTMLInputElement;
  const page = () => store.getState().activeBooks.allActiveBooksPage;
  fireEvent.change(input, { target: { value: 'Война ' } });
  act(() => vi.advanceTimersByTime(299));
  expect(page().pageNumber).toBe(2);
  act(() => vi.advanceTimersByTime(1));
  expect(page().pageNumber).toBe(1);
  expect(page().activeBookFilter.bookTitle).toBe('Война');
  expect(input.value).toBe('Война ');
  fireEvent.change(input, { target: { value: input.value + 'и мир' } });
  act(() => store.dispatch(clearActiveBookFilter()));
  act(() => vi.advanceTimersByTime(300));
  expect(input.value).toBe('');
  expect(page().activeBookFilter.bookTitle).toBeUndefined();
});
