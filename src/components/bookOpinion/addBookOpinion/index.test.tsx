// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  validate: vi.fn(),
  reset: vi.fn(),
  update: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock('api', () => ({
  bookOpinionApi: { update: mocks.update },
  isBadStatusCode: (status: number) => status > 204,
}));
vi.mock('store', () => ({ userSelectors: {}, useAppSelector: () => true }));
vi.mock('common', () => ({ ROUT_PAGE_NAME: { USER_LOGIN: '/login' } }));
vi.mock('app/useLoginRedirect', () => ({ useLoginRedirect: () => vi.fn() }));
vi.mock('antd/es/input/TextArea', () => ({ default: () => <textarea /> }));
vi.mock('antd', () => {
  const Form = Object.assign(
    ({ children, onValuesChange }: any) => (
      <div onChange={() => onValuesChange?.()}>{children}</div>
    ),
    {
      useForm: () => [{ validateFields: mocks.validate, resetFields: mocks.reset }],
      Item: ({ children }: any) => <div>{children}</div>,
    },
  );

  return {
    Form,
    Modal: ({ open, children, footer }: any) =>
      open ? (
        <div role="dialog">
          {children}
          {footer}
        </div>
      ) : null,
    Button: ({ children, onClick, loading }: any) => (
      <button onClick={onClick} disabled={loading}>
        {children}
      </button>
    ),
    Rate: () => null,
    Typography: { Paragraph: ({ children }: any) => <p>{children}</p> },
    message: { success: mocks.success, error: mocks.error },
  };
});
import AddBookOpinion from './index';

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('accepts only one submission while validation and request are pending', async () => {
  let validate!: (value: { grade: number; description: string }) => void;
  let complete!: (value: object) => void;
  mocks.validate.mockReturnValue(
    new Promise((resolve) => {
      validate = resolve;
    }),
  );
  mocks.update.mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  const onAddBookOpinion = vi.fn();
  render(<AddBookOpinion bookId="book" trigger="Open" onAddBookOpinion={onAddBookOpinion} />);
  fireEvent.click(screen.getByText('Open'));
  const submit = screen.getByText('Сохранить');
  fireEvent.click(submit);
  fireEvent.click(submit);
  expect(mocks.validate).toHaveBeenCalledTimes(1);
  await act(async () => validate({ grade: 4, description: 'Review' }));
  expect(mocks.update).toHaveBeenCalledTimes(1);
  await act(async () => complete({ status: 200, data: { success: true } }));
  expect(onAddBookOpinion).toHaveBeenCalledWith(4, 'Review');
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('allows retry after a failed request and keeps the form open', async () => {
  mocks.validate.mockResolvedValue({ grade: 4, description: 'Review' });
  mocks.update
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ status: 200, data: { success: true } });
  render(<AddBookOpinion bookId="book" trigger="Open" />);
  fireEvent.click(screen.getByText('Open'));
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(mocks.error).toHaveBeenCalled());
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(mocks.reset).not.toHaveBeenCalled();
  await waitFor(() =>
    expect((screen.getByText('Сохранить') as HTMLButtonElement).disabled).toBe(false),
  );
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(2));
});

it('allows retry after form validation fails', async () => {
  mocks.validate
    .mockRejectedValueOnce(new Error('invalid'))
    .mockResolvedValueOnce({ grade: 4, description: 'Review' });
  mocks.update.mockResolvedValue({ status: 200, data: { success: true } });
  render(<AddBookOpinion bookId="book" trigger="Open" />);
  fireEvent.click(screen.getByText('Open'));
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() =>
    expect((screen.getByText('Сохранить') as HTMLButtonElement).disabled).toBe(false),
  );
  expect(mocks.update).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
});

it('keeps a reopened review form when an earlier request succeeds', async () => {
  mocks.validate.mockResolvedValue({ grade: 4, description: 'Review' });
  let complete!: (value: object) => void;
  mocks.update.mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  render(<AddBookOpinion bookId="book" trigger="Open" />);
  fireEvent.click(screen.getByText('Open'));
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByText('Отмена'));
  fireEvent.click(screen.getByText('Open'));
  await act(async () => complete({ status: 200, data: { success: true } }));
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(mocks.reset).not.toHaveBeenCalled();
});

it('preserves edits made while a review request is pending', async () => {
  mocks.validate.mockResolvedValue({ grade: 4, description: 'Original' });
  let complete!: (value: object) => void;
  mocks.update.mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  render(<AddBookOpinion bookId="book" trigger="Open" />);
  fireEvent.click(screen.getByText('Open'));
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(mocks.update).toHaveBeenCalledTimes(1));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'New draft' } });
  await act(async () => complete({ status: 200, data: { success: true } }));
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('New draft');
  expect(mocks.reset).not.toHaveBeenCalled();
});
