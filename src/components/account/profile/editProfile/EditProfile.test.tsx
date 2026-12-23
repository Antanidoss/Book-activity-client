// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  confirm: vi.fn(),
  update: vi.fn(),
  categories: vi.fn(),
  dispatch: vi.fn(),
}));
vi.mock('api', () => ({
  userApi: {
    requestEmailChange: mocks.request,
    confirmEmailChange: mocks.confirm,
    updateUser: mocks.update,
    updateFavoriteCategories: mocks.categories,
  },
  isBadStatusCode: (status: number) => status >= 400,
}));
vi.mock('../../ExternalLoginButtons', () => ({ default: () => null }));
vi.mock('store', () => ({
  useAppDispatch: () => mocks.dispatch,
  useAppSelector: () => ({
    id: '1',
    userName: 'Jane',
    email: 'before@example.org',
    hasPassword: true,
  }),
  userSelectors: { curUser: () => {} },
  updateCurrentUserName: (user: unknown) => user,
}));
vi.mock('../FavoriteCategories', () => ({
  favoriteCategoryLimit: 3,
  CategorySelect: ({ onChange }: any) => (
    <button type="button" onClick={() => onChange([{ id: '2', title: 'Fantasy' }])}>
      Choose category
    </button>
  ),
}));
import EditProfile from './EditProfile';
import { advanceSessionGeneration } from '../../../../session';

beforeAll(() => {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
});
afterEach(() => {
  cleanup();
  window.history.replaceState(null, '', '/');
  vi.clearAllMocks();
});
const setup = (onSignOut?: () => void) => {
  const onEditProfile = vi.fn(),
    onEditCategories = vi.fn(),
    onClose = vi.fn();
  render(
    <EditProfile
      userName="Jane"
      description="Bio"
      onSignOut={onSignOut}
      categories={[{ id: '1', title: 'History' }]}
      onEditProfile={onEditProfile}
      onEditCategories={onEditCategories}
      onClose={onClose}
    />,
  );

  return { onEditProfile, onEditCategories, onClose };
};

it('saves all fields and closes the editor', async () => {
  mocks.update.mockResolvedValue({ status: 200 });
  mocks.categories.mockResolvedValue({ status: 200 });
  const { onEditProfile, onEditCategories, onClose } = setup();
  expect(screen.queryByRole('tab')).toBeNull();
  fireEvent.change(screen.getByLabelText('Псевдоним'), { target: { value: 'Jo_reader' } });
  fireEvent.change(screen.getByLabelText('Имя'), { target: { value: 'Jo' } });
  fireEvent.change(screen.getByLabelText('Фамилия'), { target: { value: 'Smith' } });
  fireEvent.change(screen.getByLabelText('О себе'), { target: { value: '' } });
  fireEvent.click(screen.getByText('Choose category'));
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(mocks.update).toHaveBeenCalledWith('Jo_reader', '', undefined, 'Jo', 'Smith');
  expect(mocks.categories).toHaveBeenCalledWith(['2']);
  expect(onEditProfile).toHaveBeenCalledWith('Jo_reader', '', 'Jo', 'Smith');
  expect(onEditCategories).toHaveBeenCalledWith([{ id: '2', title: 'Fantasy' }]);
});

it('keeps profile edits and counters when switching settings tabs', () => {
  const onSignOut = vi.fn();
  setup(onSignOut);
  expect(screen.getByRole('tab', { name: 'Профиль', selected: true })).toBeTruthy();
  expect(screen.getByText('J')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Выйти на всех устройствах' })).toBeNull();
  fireEvent.change(screen.getByLabelText('О себе'), { target: { value: 'Draft' } });
  expect(screen.getByText('5 / 100')).toBeTruthy();
  expect(screen.getByText('1 из 3')).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'Аккаунт' }));
  fireEvent.click(screen.getByRole('tab', { name: 'Профиль' }));
  expect(screen.getByDisplayValue('Draft')).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'Аккаунт' }));
  fireEvent.click(screen.getByRole('button', { name: 'Выйти на всех устройствах' }));
  expect(onSignOut).toHaveBeenCalledOnce();
});

it.each([
  ['external=success', 'status'],
  ['errorCode=99999', 'alert'],
])('shows the account tab after returning with %s', (query, role) => {
  window.history.replaceState(null, '', '/settings?' + query);
  setup(vi.fn());
  expect(screen.getByRole('tab', { name: 'Аккаунт', selected: true })).toBeTruthy();
  expect(screen.getByRole(role).textContent).toBeTruthy();
});
it('keeps edits open if categories fail after profile save', async () => {
  mocks.update.mockResolvedValue({ status: 200 });
  mocks.categories.mockRejectedValue(new Error('offline'));
  const { onEditProfile, onEditCategories, onClose } = setup();
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(mocks.categories).toHaveBeenCalled());
  expect(onEditProfile).toHaveBeenCalledWith('Jane', 'Bio', '', '');
  expect(onEditCategories).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Имя')).toBeTruthy();
});
it('validates the nickname and allows cancelling without saving', async () => {
  const { onClose } = setup();
  fireEvent.change(screen.getByLabelText('Псевдоним'), { target: { value: ' ' } });
  fireEvent.click(screen.getByText('Сохранить'));
  await screen.findByText(
    'Псевдоним должен содержать от 3 до 40 латинских букв, цифр или знаков подчёркивания.',
  );
  expect(mocks.update).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Отмена'));
  expect(onClose).toHaveBeenCalled();
});

it('prevents editing while saving', async () => {
  let finish!: (response: { status: number }) => void;
  mocks.update.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  mocks.categories.mockResolvedValue({ status: 200 });
  setup();
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() =>
    expect((screen.getByLabelText('Имя') as HTMLInputElement).disabled).toBe(true),
  );
  expect((screen.getByLabelText('О себе') as HTMLTextAreaElement).disabled).toBe(true);
  finish({ status: 200 });
  await waitFor(() => expect(mocks.categories).toHaveBeenCalled());
});

it('ignores a profile response after the session changes and does not save categories', async () => {
  let finish!: (response: { status: number }) => void;
  mocks.update.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const { onEditProfile, onClose } = setup();
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(finish).toBeDefined());
  advanceSessionGeneration();
  finish({ status: 200 });
  await waitFor(() =>
    expect((screen.getByLabelText('Имя') as HTMLInputElement).disabled).toBe(false),
  );
  expect(mocks.dispatch).not.toHaveBeenCalled();
  expect(mocks.categories).not.toHaveBeenCalled();
  expect(onEditProfile).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
});

it('ignores the categories response after the session changes', async () => {
  let finish!: (response: { status: number }) => void;
  mocks.update.mockResolvedValue({ status: 200 });
  mocks.categories.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const { onEditCategories, onClose } = setup();
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(finish).toBeDefined());
  advanceSessionGeneration();
  finish({ status: 200 });
  await waitFor(() =>
    expect((screen.getByLabelText('Имя') as HTMLInputElement).disabled).toBe(false),
  );
  expect(onEditCategories).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
});

it('keeps the current email until the new address is confirmed', async () => {
  mocks.request.mockResolvedValue({});
  mocks.confirm.mockResolvedValue(false);
  setup(vi.fn());
  fireEvent.click(screen.getByRole('tab', { name: 'Аккаунт' }));
  fireEvent.click(screen.getByRole('button', { name: 'Изменить почту' }));
  fireEvent.change(screen.getByLabelText('Новая почта'), { target: { value: 'new@example.org' } });
  fireEvent.change(screen.getByLabelText('Текущий пароль'), {
    target: { value: 'current-password' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Получить код' }));
  const code = await screen.findByLabelText('Код подтверждения');
  expect(mocks.request).toHaveBeenCalledWith('new@example.org', 'current-password');
  expect(screen.getByText('before@example.org')).toBeTruthy();
  expect(mocks.confirm).not.toHaveBeenCalled();
  fireEvent.change(code, { target: { value: '001234' } });
  fireEvent.click(screen.getByRole('button', { name: 'Подтвердить смену почты' }));
  await waitFor(() => expect(mocks.confirm).toHaveBeenCalledWith('new@example.org', '001234'));
  expect(mocks.update).not.toHaveBeenCalled();
});
