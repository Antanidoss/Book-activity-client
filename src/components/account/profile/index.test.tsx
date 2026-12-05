// @vitest-environment jsdom
vi.mock('components/common/Quotes', () => ({ default: () => null }));
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
const mocks = vi.hoisted(() => ({
  profile: vi.fn(),
  notes: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  update: vi.fn(),
  dispatch: vi.fn(),
}));
vi.mock('@apollo/client', () => ({
  useLazyQuery: (query: string) => [query === 'profile' ? mocks.profile : mocks.notes],
}));
vi.mock('query', () => ({ GET_USER_PROFILE: 'profile', GET_LAST_BOOK_NOTES: 'notes' }));
vi.mock('store', () => ({
  userSelectors: { curUser: 'user', isAuthenticated: 'auth' },
  useAppSelector: (key: string) => (key === 'user' ? { id: 'me' } : true),
  useAppDispatch: () => mocks.dispatch,
  setCurrentUser: (user: unknown) => user,
}));
vi.mock('api', () => ({
  activeBooksStatisticApi: { getActiveBooksStatistic: async () => ({ data: {} }) },
  userApi: { subscribeToUser: mocks.subscribe, unsubscribeUser: mocks.unsubscribe, updateUser: mocks.update },
  isBadStatusCode: (status: number) => status > 204,
}));
vi.mock('commonComponents', async () => ({
  CustomSpin: () => <div>Loading</div>,
  SubUnsubButton: (await import('../../common/SubUnsubButton')).SubUnsubButton,
}));
vi.mock('../../activeBooksStatistic/DetailedStatistics', () => ({ default: () => null }));
vi.mock('../../activeBooksStatistic/ReadingCalendarStatistic', () => ({ default: () => null }));
vi.mock('./editProfile/EditProfile', () => ({ default: ({ onClose }: any) => <button onClick={onClose}>Close editor</button> }));
vi.mock('./ProfileBooks', () => ({ default: () => null }));
vi.mock('./FavoriteCategories', () => ({ default: () => null }));
vi.mock('./FollowUsers', () => ({ default: ({ list, onClose }: any) => <button onClick={onClose}>Opened {list}</button> }));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  return {
    Upload: Object.assign(({ children, beforeUpload }: any) => <div><input type="file" onChange={e => beforeUpload(e.target.files?.[0])} />{children}</div>, { LIST_IGNORE: 'ignore' }),
    Avatar: Box,
    Image: Box,
    Card: Box,
    Space: Box,
    Empty: Box,
    Button: ({ children, onClick, loading }: any) => (
      <button disabled={loading} onClick={onClick}>
        {children}
      </button>
    ),
    Typography: { Paragraph: Box, Title: Box },
    message: { success: vi.fn(), error: vi.fn() },
  };
});
import Profile from './index';
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('updates subscription state and follower count after successful writes only', async () => {
  mocks.profile.mockResolvedValue({
    data: {
      userById: {
        id: 'other',
        userName: 'Reader',
        description: '',
        subscribersCount: 3,
        subscriptionsCount: 0,
        isSubscribed: false,
      },
    },
  });
  mocks.notes.mockResolvedValue({ data: { bookNotes: { items: [] } } });
  mocks.subscribe.mockResolvedValue({ status: 200 });
  mocks.unsubscribe
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ status: 200 });
  render(
    <MemoryRouter initialEntries={['/profile?userId=other']}>
      <Profile />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByText('Subscribe'));
  fireEvent.click(await screen.findByText('Unsubscribe'));
  expect(screen.getByText(/4 followers/)).toBeTruthy();
  await vi.waitFor(() =>
    expect((screen.getByText('Unsubscribe') as HTMLButtonElement).disabled).toBe(false),
  );
  expect(screen.getByText(/4 followers/)).toBeTruthy();
  fireEvent.click(screen.getByText('Unsubscribe'));
  await screen.findByText('Subscribe');
  expect(screen.getByText(/3 followers/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '3 followers' }));
  fireEvent.click(screen.getByText('Opened followers'));
  fireEvent.click(screen.getByRole('button', { name: '0 following' }));
  expect(screen.getByText('Opened following')).toBeTruthy();
});


it('shows owner controls and uploads a new avatar without changing text', async () => {
  mocks.profile.mockResolvedValue({ data: { userById: { id: 'me', userName: 'Jane', description: 'Bio', subscribersCount: 0, subscriptionsCount: 0, isSubscribed: false } } });
  mocks.notes.mockResolvedValue({ data: { bookNotes: { items: [] } } });
  mocks.update.mockResolvedValue({ status: 200 });
  const view = render(<MemoryRouter initialEntries={['/profile']}><Profile /></MemoryRouter>);
  await screen.findByText('Jane');
  expect(screen.getAllByText('Bio')).toHaveLength(1);
  expect(screen.getByText('Edit profile')).toBeTruthy();
  expect(screen.getByRole('button', { name: '0 following' }).compareDocumentPosition(screen.getByText('Edit profile')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.click(screen.getByText('Edit profile'));
  fireEvent.click(screen.getByText('Close editor'));
  const file = new File(['picture'], 'avatar.png', { type: 'image/png' });
  fireEvent.change(view.container.querySelector('input[type="file"]')!, { target: { files: [file] } });
  await vi.waitFor(() => expect(mocks.update).toHaveBeenCalledWith('Jane', 'Bio', file));
  await vi.waitFor(() => expect(mocks.dispatch).toHaveBeenCalled());
});
vi.mock('components/feed', () => ({ ProfilePosts: () => null }));
