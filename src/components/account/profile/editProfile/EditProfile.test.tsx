// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { instanceAxios } from 'api/instanceAxios';

const mocks = vi.hoisted(() => ({
  telegram: vi.fn(),
  unlink: vi.fn(),
  request: vi.fn(),
  confirm: vi.fn(),
  update: vi.fn(),
  categories: vi.fn(),
  dispatch: vi.fn(),
}));
vi.mock('../../../../telegram', async (load) => ({
  ...(await load<typeof import('../../../../telegram')>()),
  getTelegram: mocks.telegram,
}));
vi.mock('api', () => ({
  userApi: {
    unlinkTelegram: mocks.unlink,
    requestEmailChange: mocks.request,
    confirmEmailChange: mocks.confirm,
    updateUser: mocks.update,
    updateFavoriteCategories: mocks.categories,
  },
  isBadStatusCode: (status: number) => status >= 400,
}));
vi.mock('../../ExternalLoginButtons', () => ({
  default: ({ children }: { children: (link: React.ReactNode) => React.ReactNode }) =>
    children(null),
}));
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
const off = { notifications: false, reminders: false, weekly: false };
beforeEach(() => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({ data: { linked: false, ...off } });
  vi.spyOn(instanceAxios, 'post').mockResolvedValue({ status: 204 });
  vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  mocks.telegram.mockReset();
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

it('opens the Mini App for linking from a browser without transmitting launch data', async () => {
  setup(vi.fn());
  fireEvent.click(screen.getByRole('tab', { name: 'Аккаунт' }));
  const link = await screen.findByRole('link', { name: /Привязать Telegram/ });
  expect(link.getAttribute('href')).toBe('https://t.me/BookActivityBot?startapp=settings');
  expect(instanceAxios.post).not.toHaveBeenCalled();
});

it('offers a fresh Telegram launch for linking after a Mini App reload', async () => {
  mocks.telegram.mockReturnValue({ initData: '' });
  setup(vi.fn());
  const link = await screen.findByRole('link', { name: /Привязать Telegram/ });
  expect(link.getAttribute('href')).toBe('https://t.me/BookActivityBot?startapp=settings');
});

it('retries a failed settings lookup and allows opting out without another grant', async () => {
  vi.mocked(instanceAxios.get)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ data: { linked: true, ...off, notifications: true } });
  setup(vi.fn());
  fireEvent.click(screen.getByRole('tab', { name: 'Аккаунт' }));
  fireEvent.click(await screen.findByRole('button', { name: /настройки Telegram повторно/ }));
  const summary = await screen.findByRole('button', { name: /Telegram Привязан/, expanded: false });
  expect(summary.textContent).toContain('1 из 3');
  expect(screen.queryByRole('switch')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Отвязать Telegram' })).toBeNull();
  fireEvent.click(summary);
  fireEvent.click(screen.getByRole('switch', { name: /Уведомления/, checked: true }));
  await screen.findByRole('switch', { name: /Уведомления/, checked: false });
  expect(instanceAxios.put).toHaveBeenCalledWith('/user/telegram/settings', off);
  fireEvent.click(summary);
  expect(summary.textContent).toContain('Выключены');
  fireEvent.click(summary);
  expect(screen.getAllByRole('switch')).toHaveLength(3);
});

it('requires explicit linking and permission before sending any bot preferences', async () => {
  const requestWriteAccess = vi.fn();
  const openTelegramLink = vi.fn();
  mocks.telegram.mockReturnValue({ initData: 'signed', requestWriteAccess, openTelegramLink });
  setup(vi.fn());
  expect(screen.getByRole('tab', { name: 'Аккаунт', selected: true })).toBeTruthy();
  const link = await screen.findByRole('button', { name: 'Привязать Telegram' });
  expect(instanceAxios.get).toHaveBeenCalledWith('/user/telegram/settings', expect.anything());
  expect(instanceAxios.post).not.toHaveBeenCalled();
  fireEvent.click(link);
  const grant = await screen.findByRole('button', { name: 'Разрешить сообщения' });
  expect(instanceAxios.post).toHaveBeenCalledWith('/user/telegram/link', {
    initData: 'signed',
    userId: '1',
  });
  expect(requestWriteAccess).not.toHaveBeenCalled();
  fireEvent.click(grant);
  act(() => requestWriteAccess.mock.calls[0][0](false));
  expect(screen.getByRole('status').textContent).toMatch(/запустите бота/i);
  fireEvent.click(screen.getByRole('link', { name: '@BookActivityBot' }));
  expect(openTelegramLink).toHaveBeenCalledWith('https://t.me/BookActivityBot');
  expect(screen.queryByRole('switch')).toBeNull();
  fireEvent.click(grant);
  act(() => requestWriteAccess.mock.calls[1][0](true));
  expect(instanceAxios.put).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('switch', { name: /17:00 UTC/ }));
  await waitFor(() =>
    expect(instanceAxios.put).toHaveBeenCalledWith('/user/telegram/settings', {
      ...off,
      reminders: true,
    }),
  );
  await screen.findByRole('switch', { name: /17:00 UTC/, checked: true });
});

it('ignores completion of an old link request after switching accounts', async () => {
  mocks.telegram.mockReturnValue({ initData: 'signed' });
  let finish!: () => void;
  vi.mocked(instanceAxios.post).mockReturnValue(
    new Promise((resolve) => {
      finish = () => resolve({ status: 204 });
    }),
  );
  setup(vi.fn());
  fireEvent.click(await screen.findByRole('button', { name: 'Привязать Telegram' }));
  advanceSessionGeneration();
  await act(async () => finish());
  expect(screen.queryByRole('button', { name: /Telegram Привязан/ })).toBeNull();
});

it('allows browser opt-in after starting the bot, keeps previous choices on error and confirms unlinking', async () => {
  vi.mocked(instanceAxios.get).mockResolvedValue({ data: { linked: true, ...off } });
  setup(vi.fn());
  fireEvent.click(screen.getByRole('tab', { name: 'Аккаунт' }));
  fireEvent.click(await screen.findByRole('button', { name: /Telegram Привязан/ }));
  const chat = await screen.findByRole('link', { name: '@BookActivityBot' });
  expect(chat.getAttribute('href')).toBe('https://t.me/BookActivityBot');
  expect(screen.queryByRole('switch')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /бот.*запущен/i }));
  expect(instanceAxios.put).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('switch', { name: /09:00 UTC/ }));
  await screen.findByRole('switch', { name: /09:00 UTC/, checked: true });
  vi.mocked(instanceAxios.put).mockRejectedValueOnce(new Error('offline'));
  await act(async () => {
    fireEvent.click(screen.getByRole('switch', { name: /Уведомления/ }));
  });
  expect(instanceAxios.put).toHaveBeenLastCalledWith('/user/telegram/settings', {
    notifications: true,
    reminders: false,
    weekly: true,
  });
  expect(screen.getByRole('switch', { name: /Уведомления/, checked: false })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Отвязать Telegram' }));
  await screen.findByText(/Вы выйдете.*на всех устройствах/);
  expect(mocks.unlink).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Отвязать и выйти' }));
  await waitFor(() => expect(mocks.unlink).toHaveBeenCalledOnce());
});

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
it('explains how to retry a Telegram link after the recent login window', () => {
  window.history.replaceState(null, '', '/settings?errorCode=1013');
  setup(vi.fn());
  expect(screen.getByRole('alert').textContent).toContain('привяжите Telegram в течение 5 минут');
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
