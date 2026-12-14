// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ add: vi.fn() }));
vi.mock('api', () => ({ authorApi: { addAuthor: mocks.add } }));
import AddAuthor from './index';

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }),
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  mocks.add.mockReset();
});

it('reports a rejected author instead of claiming success', async () => {
  mocks.add.mockResolvedValue({ success: false });
  const success = vi.spyOn(message, 'success');
  const error = vi.spyOn(message, 'error');
  render(<AddAuthor />);
  fireEvent.change(screen.getByLabelText('Имя'), { target: { value: 'Jane' } });
  fireEvent.change(screen.getByLabelText('Фамилия'), { target: { value: 'Austen' } });
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  await waitFor(() =>
    expect(error).toHaveBeenCalledWith('Не удалось добавить автора. Попробуйте ещё раз.'),
  );
  expect(success).not.toHaveBeenCalled();
});

it('reports a successful author creation', async () => {
  mocks.add.mockResolvedValue({ success: true });
  const success = vi.spyOn(message, 'success');
  render(<AddAuthor />);
  fireEvent.change(screen.getByLabelText('Имя'), { target: { value: 'Jane' } });
  fireEvent.change(screen.getByLabelText('Фамилия'), { target: { value: 'Austen' } });
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  await waitFor(() => expect(success).toHaveBeenCalledWith('Автор добавлен'));
  expect(mocks.add).toHaveBeenCalledWith('Jane', 'Austen');
});

it('reports a network error without claiming success', async () => {
  mocks.add.mockRejectedValue(new Error('offline'));
  const success = vi.spyOn(message, 'success');
  const error = vi.spyOn(message, 'error');
  render(<AddAuthor />);
  fireEvent.change(screen.getByLabelText('Имя'), { target: { value: 'Jane' } });
  fireEvent.change(screen.getByLabelText('Фамилия'), { target: { value: 'Austen' } });
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  await waitFor(() =>
    expect(error).toHaveBeenCalledWith('Не удалось добавить автора. Попробуйте ещё раз.'),
  );
  expect(success).not.toHaveBeenCalled();
});

it('does not send an author without required names', async () => {
  render(<AddAuthor />);
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  expect(await screen.findByText('Введите имя')).toBeTruthy();
  expect(await screen.findByText('Введите фамилию')).toBeTruthy();
  expect(mocks.add).not.toHaveBeenCalled();
});

it('ignores repeated submissions while saving and allows retry after failure', async () => {
  let reject!: (error: Error) => void;
  mocks.add
    .mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = fail;
      }),
    )
    .mockResolvedValueOnce({ success: true });
  render(<AddAuthor />);
  fireEvent.change(screen.getByLabelText('Имя'), { target: { value: 'Jane' } });
  fireEvent.change(screen.getByLabelText('Фамилия'), { target: { value: 'Austen' } });
  const form = screen.getByRole('button', { name: 'Сохранить' }).closest('form')!;
  fireEvent.submit(form);
  await waitFor(() => expect(mocks.add).toHaveBeenCalled());
  fireEvent.submit(form);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(mocks.add).toHaveBeenCalledTimes(1);
  reject(new Error('offline'));
  await waitFor(() =>
    expect(form.querySelector('button')?.className).not.toContain('ant-btn-loading'),
  );
  fireEvent.submit(form);
  await waitFor(() => expect(mocks.add).toHaveBeenCalledTimes(2));
});
