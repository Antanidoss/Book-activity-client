// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ auth: vi.fn(), navigate: vi.fn(), dispatch: vi.fn() }));
vi.mock('api', () => ({
  userApi: { auth: mocks.auth },
  apiErrorKey: () => 'Что-то пошло не так. Попробуйте ещё раз.',
}));
vi.mock('../ExternalLoginButtons', () => ({ default: () => null }));
vi.mock('store', () => ({
  setCurrentUser: vi.fn(),
  userSelectors: { isAuthenticated: 'auth' },
  useAppDispatch: () => mocks.dispatch,
  useAppSelector: () => false,
}));
vi.mock('common', () => ({
  ROUT_PAGE_NAME: { ALL_BOOKS: '/books', USER_REGISTRATION: '/registration' },
}));
vi.mock('commonComponents', () => ({
  FormErrorMessage: ({ errorMessage }: any) => <div>{errorMessage}</div>,
}));
vi.mock('react-router-dom', () => ({
  useNavigate: () => mocks.navigate,
  useLocation: () => ({ state: { returnTo: '/activity' } }),
  Link: ({ children }: any) => <div>{children}</div>,
}));
vi.mock('antd/es/form/Form', () => ({ useForm: () => [{}] }));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  const Form = ({ children, onFinish }: any) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onFinish({ email: 'a', password: 'b', rememberMe: true });
      }}
    >
      {children}
    </form>
  );
  Form.Item = Box;
  const Input = () => <input />;
  Input.Password = Input;
  const Button = ({ children, loading }: any) => (
    <button type="submit" disabled={loading}>
      {children}
    </button>
  );

  return {
    Form,
    Input,
    Checkbox: Box,
    Button,
    Card: Box,
    Typography: { Paragraph: Box, Title: Box },
  };
});
it('returns to the requested page after login', async () => {
  mocks.auth.mockResolvedValueOnce({
    success: true,
    result: { userName: 'Reader', userId: 'id', roles: [] },
  });
  render(<Login />);
  fireEvent.submit(screen.getByText('Войти').closest('form')!);
  await vi.waitFor(() =>
    expect(mocks.navigate).toHaveBeenCalledWith('/activity', { replace: true }),
  );
});
import Login from './index';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it('lets the user retry after a network error', async () => {
  mocks.auth.mockRejectedValueOnce(new Error('offline'));
  render(<Login />);
  fireEvent.submit(screen.getByText('Войти').closest('form')!);
  await vi.waitFor(() =>
    expect((screen.getByText('Войти') as HTMLButtonElement).disabled).toBe(false),
  );
  expect((screen.getByText('Войти') as HTMLButtonElement).disabled).toBe(false);
});
