// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  add: vi.fn(),
  reset: vi.fn(),
  validate: vi.fn().mockResolvedValue({ note: 'My note' }),
  currentNote: vi.fn().mockReturnValue('My note'),
}));
vi.mock('api', () => ({ bookNoteApi: { addBookNote: mocks.add }, ocrApi: {} }));
vi.mock('commonComponents', () => ({ UploadImage: () => null }));
vi.mock('antd/es/input/TextArea', () => ({ default: () => <textarea defaultValue="My note" /> }));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  const Form = Object.assign(Box, {
    useForm: () => [
      {
        validateFields: mocks.validate,
        resetFields: mocks.reset,
        getFieldValue: mocks.currentNote,
      },
    ],
    Item: Box,
  });

  return {
    Form,
    Button: ({ children, onClick, loading }: any) => (
      <button disabled={loading} onClick={onClick}>
        {children}
      </button>
    ),
    Modal: ({ children, footer, open }: any) =>
      open ? (
        <div>
          {children}
          {footer}
        </div>
      ) : null,
    ColorPicker: () => null,
    Row: Box,
    Typography: { Paragraph: Box },
    message: { success: vi.fn(), error: vi.fn() },
  };
});
import AddBookNote from './index';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it('preserves note text when saving fails', async () => {
  mocks.add.mockResolvedValueOnce(false);
  render(<AddBookNote activeBookId="book" trigger="Add note" />);
  fireEvent.click(screen.getByText('Add note'));
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledOnce());
  expect(mocks.reset).not.toHaveBeenCalled();
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('My note');
});
it('warns before publishing a quote', () => {
  render(<AddBookNote activeBookId="book" trigger="Опубликовать цитату" publicQuote />);
  fireEvent.click(screen.getByText('Опубликовать цитату'));
  expect(screen.getByText('Эта цитата будет видна другим пользователям.')).toBeTruthy();
});

it('publishes without color controls without sending colors', async () => {
  mocks.add.mockResolvedValueOnce({ status: 200, data: { success: true } });
  render(<AddBookNote activeBookId="book" trigger="Опубликовать цитату" publicQuote />);
  fireEvent.click(screen.getByText('Опубликовать цитату'));
  expect(screen.queryByText('Цвет заметки')).toBeNull();
  expect(screen.queryByText('Цвет текста')).toBeNull();
  fireEvent.click(screen.getByText('Опубликовать'));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledWith('book', 'My note', true, undefined));
});

it('keeps the selected location after the selection is cleared', async () => {
  mocks.add.mockResolvedValueOnce({ status: 200, data: { success: true } });
  const location = { quoteFileVersion: 'v1', quoteLocation: 'pdf:2:0:7' };
  const view = render(
    <AddBookNote
      activeBookId="book"
      trigger="Опубликовать цитату"
      publicQuote
      location={location}
    />,
  );
  fireEvent.click(screen.getByText('Опубликовать цитату'));
  view.rerender(<AddBookNote activeBookId="book" trigger="Опубликовать цитату" publicQuote />);
  fireEvent.click(screen.getByText('Опубликовать'));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledWith('book', 'My note', true, location));
});

it('submits once while validation and saving are pending, then permits retry', async () => {
  let validate!: (value: { note: string }) => void;
  let reject!: (error: Error) => void;
  mocks.validate.mockReturnValueOnce(
    new Promise((resolve) => {
      validate = resolve;
    }),
  );
  mocks.add
    .mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = fail;
      }),
    )
    .mockResolvedValueOnce({ status: 200, data: { success: true } });
  render(<AddBookNote activeBookId="book" trigger="Add note" />);
  fireEvent.click(screen.getByText('Add note'));
  fireEvent.click(screen.getByText('Сохранить'));
  fireEvent.click(screen.getByText('Сохранить'));
  expect(mocks.validate).toHaveBeenCalledTimes(1);
  await act(async () => validate({ note: 'My note' }));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByText('Сохранить'));
  expect(mocks.add).toHaveBeenCalledTimes(1);
  await act(async () => reject(new Error('offline')));
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledTimes(2));
});

it('allows another attempt after validation fails', async () => {
  mocks.validate
    .mockRejectedValueOnce({ errorFields: [] })
    .mockResolvedValueOnce({ note: 'My note' });
  mocks.add.mockResolvedValueOnce({ status: 200, data: { success: true } });
  render(<AddBookNote activeBookId="book" trigger="Add note" />);
  fireEvent.click(screen.getByText('Add note'));
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() =>
    expect((screen.getByText('Сохранить') as HTMLButtonElement).disabled).toBe(false),
  );
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledTimes(1));
});

it.each(['success', 'error'])(
  'preserves a new draft when an older submission ends with %s',
  async (outcome) => {
    let finish!: (value: any) => void;
    let fail!: (error: Error) => void;
    mocks.add.mockReturnValueOnce(
      new Promise((resolve, reject) => {
        finish = resolve;
        fail = reject;
      }),
    );
    render(<AddBookNote activeBookId="book" trigger="Add note" />);
    fireEvent.click(screen.getByText('Add note'));
    fireEvent.click(screen.getByText('Сохранить'));
    await waitFor(() => expect(mocks.add).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByText('Отмена'));
    fireEvent.click(screen.getByText('Add note'));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'New draft' } });
    await act(async () =>
      outcome === 'success'
        ? finish({ status: 200, data: { success: true } })
        : fail(new Error('offline')),
    );
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('New draft');
    expect(mocks.reset).not.toHaveBeenCalled();
  },
);

it('does not submit if the dialog was closed while validation was pending', async () => {
  let finish!: (value: { note: string }) => void;
  mocks.validate.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  render(<AddBookNote activeBookId="book" trigger="Add note" />);
  fireEvent.click(screen.getByText('Add note'));
  fireEvent.click(screen.getByText('Сохранить'));
  fireEvent.click(screen.getByText('Отмена'));
  await act(async () => finish({ note: 'Old draft' }));
  expect(mocks.add).not.toHaveBeenCalled();
});

it('preserves edits made while the current submission is pending', async () => {
  let finish!: (value: object) => void;
  mocks.add.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  render(<AddBookNote activeBookId="book" trigger="Add note" />);
  fireEvent.click(screen.getByText('Add note'));
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledOnce());
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Updated draft' } });
  mocks.currentNote.mockReturnValueOnce('Updated draft');
  await act(async () => finish({ status: 200, data: { success: true } }));
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('Updated draft');
  expect(mocks.reset).not.toHaveBeenCalled();
});
