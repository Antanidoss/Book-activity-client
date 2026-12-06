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
  fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Jane' } });
  fireEvent.change(screen.getByLabelText('Surname'), { target: { value: 'Austen' } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  await waitFor(() => expect(error).toHaveBeenCalledWith('Failed to add author. Try again.'));
  expect(success).not.toHaveBeenCalled();
});

it('reports a successful author creation', async () => {
  mocks.add.mockResolvedValue({ success: true });
  const success = vi.spyOn(message, 'success');
  render(<AddAuthor />);
  fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Jane' } });
  fireEvent.change(screen.getByLabelText('Surname'), { target: { value: 'Austen' } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  await waitFor(() => expect(success).toHaveBeenCalledWith('Author added'));
  expect(mocks.add).toHaveBeenCalledWith('Jane', 'Austen');
});

it('reports a network error without claiming success', async () => {
  mocks.add.mockRejectedValue(new Error('offline'));
  const success = vi.spyOn(message, 'success');
  const error = vi.spyOn(message, 'error');
  render(<AddAuthor />);
  fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Jane' } });
  fireEvent.change(screen.getByLabelText('Surname'), { target: { value: 'Austen' } });
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  await waitFor(() => expect(error).toHaveBeenCalledWith('Failed to add author. Try again.'));
  expect(success).not.toHaveBeenCalled();
});

it('does not send an author without required names', async () => {
  render(<AddAuthor />);
  fireEvent.click(screen.getByRole('button', { name: 'Submit' }));
  expect(await screen.findByText('Please input first name!')).toBeTruthy();
  expect(await screen.findByText('Please input surname!')).toBeTruthy();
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
  fireEvent.change(screen.getByLabelText('First name'), { target: { value: 'Jane' } });
  fireEvent.change(screen.getByLabelText('Surname'), { target: { value: 'Austen' } });
  const form = screen.getByRole('button', { name: 'Submit' }).closest('form')!;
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
