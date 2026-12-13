// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ update: vi.fn(), categories: vi.fn(), dispatch: vi.fn() }));
vi.mock('app/language', () => ({ translate: (value: string) => value, useLanguage: () => {} }));
vi.mock('api', () => ({
  userApi: { updateUser: mocks.update, updateFavoriteCategories: mocks.categories },
  isBadStatusCode: (status: number) => status >= 400,
}));
vi.mock('../../ExternalLoginButtons', () => ({ default: () => null }));
vi.mock('store', () => ({
  useAppDispatch: () => mocks.dispatch,
  useAppSelector: () => ({ id: '1', userName: 'Jane' }),
  userSelectors: { curUser: () => {} },
  updateCurrentUserName: (user: unknown) => user,
}));
vi.mock('../FavoriteCategories', () => ({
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
  vi.clearAllMocks();
});
const setup = () => {
  const onEditProfile = vi.fn(),
    onEditCategories = vi.fn(),
    onClose = vi.fn();
  render(
    <EditProfile
      userName="Jane"
      description="Bio"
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
  fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'Jo_reader' } });
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Jo' } });
  fireEvent.change(screen.getByLabelText('Surname'), { target: { value: 'Smith' } });
  fireEvent.change(screen.getByLabelText('About me'), { target: { value: '' } });
  fireEvent.click(screen.getByText('Choose category'));
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(mocks.update).toHaveBeenCalledWith('Jo_reader', '', undefined, 'Jo', 'Smith');
  expect(mocks.categories).toHaveBeenCalledWith(['2']);
  expect(onEditProfile).toHaveBeenCalledWith('Jo_reader', '', 'Jo', 'Smith');
  expect(onEditCategories).toHaveBeenCalledWith([{ id: '2', title: 'Fantasy' }]);
});

it('offers sign out in profile settings', () => {
  const onSignOut = vi.fn();
  render(
    <EditProfile
      userName="Jane"
      categories={[]}
      onEditProfile={vi.fn()}
      onEditCategories={vi.fn()}
      onClose={vi.fn()}
      onSignOut={onSignOut}
    />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Sign out on all devices' }));
  expect(onSignOut).toHaveBeenCalledOnce();
});
it('keeps edits open if categories fail after profile save', async () => {
  mocks.update.mockResolvedValue({ status: 200 });
  mocks.categories.mockRejectedValue(new Error('offline'));
  const { onEditProfile, onEditCategories, onClose } = setup();
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(mocks.categories).toHaveBeenCalled());
  expect(onEditProfile).toHaveBeenCalledWith('Jane', 'Bio', '', '');
  expect(onEditCategories).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Name')).toBeTruthy();
});
it('validates the nickname and allows cancelling without saving', async () => {
  const { onClose } = setup();
  fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: ' ' } });
  fireEvent.click(screen.getByText('Save'));
  await screen.findByText('Use 3 to 40 Latin letters, numbers or underscores for your nickname.');
  expect(mocks.update).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Cancel'));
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
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() =>
    expect((screen.getByLabelText('Name') as HTMLInputElement).disabled).toBe(true),
  );
  expect((screen.getByLabelText('About me') as HTMLTextAreaElement).disabled).toBe(true);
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
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(finish).toBeDefined());
  advanceSessionGeneration();
  finish({ status: 200 });
  await waitFor(() =>
    expect((screen.getByLabelText('Name') as HTMLInputElement).disabled).toBe(false),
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
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(finish).toBeDefined());
  advanceSessionGeneration();
  finish({ status: 200 });
  await waitFor(() =>
    expect((screen.getByLabelText('Name') as HTMLInputElement).disabled).toBe(false),
  );
  expect(onEditCategories).not.toHaveBeenCalled();
  expect(onClose).not.toHaveBeenCalled();
});
