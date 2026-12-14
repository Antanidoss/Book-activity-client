// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ add: vi.fn() }));
vi.mock('api', () => ({ bookApi: { addCategory: mocks.add } }));
import AddCategory from './index';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: () => ({
    matches: false,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  }),
});
it('creates a category and selects the returned existing or new category', async () => {
  mocks.add.mockResolvedValue({ id: 'id', title: 'Fantasy' });
  const onAdded = vi.fn();
  render(<AddCategory onAdded={onAdded} />);
  fireEvent.change(screen.getByLabelText('Новая категория'), { target: { value: '  Fantasy  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Добавить категорию' }));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledWith('Fantasy'));
  await waitFor(() => expect(onAdded).toHaveBeenCalledWith({ id: 'id', title: 'Fantasy' }));
  await waitFor(() =>
    expect((screen.getByLabelText('Новая категория') as HTMLInputElement).value).toBe(''),
  );
});

it('preserves a new category typed while an earlier request is pending', async () => {
  let complete!: (value: { id: string; title: string }) => void;
  mocks.add.mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  const onAdded = vi.fn();
  render(<AddCategory onAdded={onAdded} />);
  const input = screen.getByLabelText('Новая категория') as HTMLInputElement;
  fireEvent.change(input, { target: { value: 'First' } });
  fireEvent.click(screen.getByRole('button', { name: 'Добавить категорию' }));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledWith('First'));
  fireEvent.change(input, { target: { value: 'Second' } });
  complete({ id: 'first', title: 'First' });
  await waitFor(() => expect(onAdded).toHaveBeenCalledWith({ id: 'first', title: 'First' }));
  expect((screen.getByLabelText('Новая категория') as HTMLInputElement).value).toBe('Second');
});

it('preserves the value after a failure and allows a retry', async () => {
  mocks.add
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ id: 'id', title: 'Fantasy' });
  render(<AddCategory />);
  const input = screen.getByLabelText('Новая категория') as HTMLInputElement;
  fireEvent.change(input, { target: { value: 'Fantasy' } });
  fireEvent.click(screen.getByRole('button', { name: 'Добавить категорию' }));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledTimes(1));
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Добавить категорию' })).not.toHaveProperty(
      'disabled',
      true,
    ),
  );
  expect(input.value).toBe('Fantasy');
  fireEvent.click(screen.getByRole('button', { name: 'Добавить категорию' }));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledTimes(2));
});
