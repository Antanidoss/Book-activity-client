// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ add: vi.fn(), navigate: vi.fn() }));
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

  return { Form, Input, Button, Card: Box, Typography: { Paragraph: Box, Title: Box } };
});
import Registration from './index';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it('sends a newly registered reader to login while preserving the return page', async () => {
  mocks.add.mockResolvedValue({ success: true });
  render(<Registration />);
  fireEvent.submit(screen.getByText('Register').closest('form')!);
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
    errorMessage: 'Something went wrong. Please try again.',
  });
  render(<Registration />);
  fireEvent.submit(screen.getByText('Register').closest('form')!);
  await vi.waitFor(() =>
    expect((screen.getByText('Register') as HTMLButtonElement).disabled).toBe(false),
  );
  expect(screen.queryByText('Something went wrong. Please try again.')).toBeNull();
  expect((screen.getByText('Register') as HTMLButtonElement).disabled).toBe(false);
  expect(mocks.navigate).not.toHaveBeenCalled();
});
