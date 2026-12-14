// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ add: vi.fn(), signIn: vi.fn(), navigate: vi.fn() }));
vi.mock('components/common/ImageCropModal', () => ({
  default: ({ file, onConfirm }: any) =>
    file ? (
      <button
        type="button"
        onClick={() => onConfirm(new File(['cropped'], 'cropped.png', { type: 'image/png' }))}
      >
        Apply crop
      </button>
    ) : null,
}));
vi.mock('../useSignIn', () => ({ useSignIn: () => mocks.signIn }));
vi.mock('api', () => ({ userApi: { addUser: mocks.add } }));
vi.mock('common', () => ({ ROUT_PAGE_NAME: { USER_LOGIN: '/login', ALL_BOOKS: '/books' } }));
vi.mock('commonComponents', () => ({
  UploadImage: () => null,
  FormErrorMessage: ({ errorMessage }: { errorMessage: string }) => <div>{errorMessage}</div>,
}));
vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useLocation: () => ({ state: { returnTo: '/activity' } }),
  Link: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock('antd', () => {
  const Box = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  const Form = Object.assign(
    ({ children, onFinish }: { children: React.ReactNode; onFinish: (values: object) => void }) => (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onFinish({
            userName: 'Reader',
            email: 'reader@example.com',
            password: 'StrongPassword123!',
          });
        }}
      >
        {children}
      </form>
    ),
    { Item: Box },
  );
  const Input = Object.assign(() => <input />, { Password: () => <input /> });
  const Button = ({ children, loading }: { children: React.ReactNode; loading: boolean }) => (
    <button disabled={loading}>{children}</button>
  );

  const Upload = Object.assign(
    ({ children, beforeUpload }: any) => (
      <div>
        {children}
        <input type="file" onChange={(event) => beforeUpload(event.target.files![0])} />
      </div>
    ),
    { LIST_IGNORE: 'ignore' },
  );

  return {
    Form,
    Input,
    Button,
    Upload,
    message: { error: vi.fn() },
    Card: Box,
    Typography: { Paragraph: Box, Title: Box },
  };
});
import Registration from './index';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('opens the return page in a short session after registration', async () => {
  mocks.add.mockResolvedValue({ success: true });
  mocks.signIn.mockResolvedValue(true);
  render(<Registration />);
  fireEvent.submit(screen.getByText('Зарегистрироваться').closest('form')!);
  await vi.waitFor(() =>
    expect(mocks.navigate).toHaveBeenCalledWith('/activity', { replace: true }),
  );
  expect(mocks.signIn).toHaveBeenCalledWith('reader@example.com', 'StrongPassword123!', false);
});

it('preserves the return page for manual login if automatic sign-in fails', async () => {
  mocks.signIn.mockRejectedValueOnce(new Error('offline'));
  mocks.add.mockResolvedValue({ success: true });
  render(<Registration />);
  fireEvent.submit(screen.getByText('Зарегистрироваться').closest('form')!);
  await vi.waitFor(() =>
    expect(mocks.navigate).toHaveBeenCalledWith('/login', {
      replace: true,
      state: { returnTo: '/activity', registered: true },
    }),
  );
});

it('keeps the form available when registration fails', async () => {
  mocks.add.mockResolvedValue({
    success: false,
    errorMessage: 'Что-то пошло не так. Попробуйте ещё раз.',
  });
  render(<Registration />);
  fireEvent.submit(screen.getByText('Зарегистрироваться').closest('form')!);
  await vi.waitFor(() =>
    expect((screen.getByText('Зарегистрироваться') as HTMLButtonElement).disabled).toBe(false),
  );
  expect(screen.queryByText('Что-то пошло не так. Попробуйте ещё раз.')).toBeNull();
  expect((screen.getByText('Зарегистрироваться') as HTMLButtonElement).disabled).toBe(false);
  expect(mocks.navigate).not.toHaveBeenCalled();
});

it('registers with the confirmed avatar crop', async () => {
  mocks.add.mockResolvedValue({ success: true });
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:avatar'), revokeObjectURL: vi.fn() }),
  );
  const { container } = render(<Registration />);
  fireEvent.change(container.querySelector('input[type=file]')!, {
    target: { files: [new File(['photo'], 'photo.png', { type: 'image/png' })] },
  });
  fireEvent.click(screen.getByText('Apply crop'));
  fireEvent.submit(screen.getByText('Зарегистрироваться').closest('form')!);
  expect(mocks.add).toHaveBeenCalledWith(
    'Reader',
    'reader@example.com',
    'StrongPassword123!',
    expect.objectContaining({ name: 'cropped.png' }),
    undefined,
    undefined,
  );
});
