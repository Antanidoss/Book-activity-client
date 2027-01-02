vi.mock('components/common/ImageCropModal', () => ({
  default: ({ file, onConfirm, onCancel }: any) =>
    file ? (
      <div>
        <button onClick={() => onConfirm(file)}>Apply crop</button>
        <button onClick={onCancel}>Cancel crop</button>
      </div>
    ) : null,
}));
// @vitest-environment jsdom
vi.mock('components/common/Quotes', () => ({ default: () => <p>All quotes</p> }));
vi.mock('./ProfileOverview', () => ({ default: () => <p>Latest activity</p> }));
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter, useNavigate } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  profile: vi.fn(),
  dna: vi.fn(async () => ({
    data: { completed: 0, favorites: 0, traits: [], recommendation: null },
  })),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
  update: vi.fn(),
  dispatch: vi.fn(),
  editor: vi.fn(),
  logout: vi.fn(),
}));
vi.mock('@apollo/client', () => ({
  useLazyQuery: () => [mocks.profile],
}));
vi.mock('query', () => ({ GET_USER_PROFILE: 'profile' }));
vi.mock('store', () => ({
  userSelectors: { curUser: 'user', isAuthenticated: 'auth' },
  useAppSelector: (key: string) => (key === 'user' ? { id: 'me' } : true),
  useAppDispatch: () => mocks.dispatch,
  updateCurrentUserAvatar: (user: unknown) => user,
}));
vi.mock('components/diary/DiaryPanel', () => ({ default: () => null }));
vi.mock('components/shelves', () => ({ ShelfButton: () => null }));
vi.mock('api/instanceAxios', () => ({ instanceAxios: { get: mocks.dna } }));
vi.mock('api', () => ({
  activeBooksStatisticApi: { getActiveBooksStatistic: async () => ({ data: {} }) },
  userApi: {
    subscribeToUser: mocks.subscribe,
    unsubscribeUser: mocks.unsubscribe,
    updateUser: mocks.update,
    logout: mocks.logout,
  },
  isBadStatusCode: (status: number) => status > 204,
}));
vi.mock('commonComponents', async () => ({
  CustomSpin: () => <div>Loading</div>,
  SubUnsubButton: (await import('../../common/SubUnsubButton')).SubUnsubButton,
}));
vi.mock('../../activeBooksStatistic/DetailedStatistics', () => ({ default: () => null }));
vi.mock('../../activeBooksStatistic/ReadingCalendarStatistic', () => ({ default: () => null }));
vi.mock('./editProfile/EditProfile', () => ({
  default: (props: any) => {
    mocks.editor(props);

    return <button onClick={props.onClose}>Close editor</button>;
  },
}));
vi.mock('./ProfileReviews', () => ({ default: () => <p>All reviews</p> }));
vi.mock('./ProfileBooks', () => ({ default: () => <p>All shelves</p> }));
vi.mock('./ProfileAchievements', () => ({
  default: ({ userId, isOwner }: { userId: string; isOwner: boolean }) => (
    <section aria-label={`Achievements for ${userId}`}>{isOwner && 'Manage badges'}</section>
  ),
}));
vi.mock('./FavoriteCategories', () => ({
  default: ({ categories }: any) => (
    <div>
      {categories.map((category: any) => (
        <span key={category.id}>{category.title}</span>
      ))}
    </div>
  ),
}));
vi.mock('./FollowUsers', () => ({
  default: ({ list, onClose }: any) => <button onClick={onClose}>Opened {list}</button>,
}));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;

  return {
    Upload: Object.assign(
      ({ children, beforeUpload }: any) => (
        <div>
          <input type="file" onChange={(e) => beforeUpload(e.target.files?.[0])} />
          {children}
        </div>
      ),
      { LIST_IGNORE: 'ignore' },
    ),
    Avatar: ({ src, icon }: any) => <div>{src ?? icon}</div>,
    Image: ({ src }: any) => <img src={src} alt="profile avatar" />,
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
import { activeBooksStatisticApi } from 'api';
import { advanceSessionGeneration } from '../../../session';

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('opens settings for the current user and keeps the page on a stale logout', async () => {
  mocks.profile.mockResolvedValue({
    data: {
      userById: {
        id: 'me',
        userName: 'Jane',
        description: '',
        favoriteCategories: [],
        subscribersCount: 0,
        subscriptionsCount: 0,
      },
    },
  });
  mocks.logout.mockResolvedValue(false);
  render(
    <MemoryRouter initialEntries={['/settings?userId=other']}>
      <Profile />
    </MemoryRouter>,
  );
  await screen.findByText('Close editor');
  expect(mocks.profile).toHaveBeenCalledWith(
    expect.objectContaining({ variables: { userId: 'me' } }),
  );
  await act(async () => {
    await mocks.editor.mock.calls.at(-1)![0].onSignOut();
  });
  expect(mocks.logout).toHaveBeenCalledOnce();
  expect(screen.getByText('Close editor')).toBeTruthy();
});

it('does not apply a late profile save to a different profile', async () => {
  mocks.profile.mockImplementation(({ variables }) =>
    Promise.resolve({
      data: {
        userById: {
          id: variables.userId,
          userName: variables.userId === 'me' ? 'Jane' : 'Other',
          description: variables.userId === 'me' ? 'Owner bio' : 'Other bio',
          favoriteCategories:
            variables.userId === 'me' ? [] : [{ id: 'other-cat', title: 'Other category' }],
          subscribersCount: 0,
          subscriptionsCount: 0,
        },
      },
    }),
  );
  const Navigate = () => {
    const navigate = useNavigate();

    return <button onClick={() => navigate('/profile?userId=other')}>Other profile</button>;
  };

  render(
    <MemoryRouter initialEntries={['/profile']}>
      <Navigate />
      <Profile />
    </MemoryRouter>,
  );
  await screen.findByText('Jane');
  fireEvent.click(screen.getByText('Редактировать профиль'));
  const editor = mocks.editor.mock.calls.at(-1)![0];
  fireEvent.click(screen.getByText('Other profile'));
  await screen.findByText('Other');
  act(() => {
    editor.onEditProfile('Changed Jane', 'Changed bio');
    editor.onEditCategories([{ id: 'owner-cat', title: 'Owner category' }]);
  });
  expect(screen.getByText('Other')).toBeTruthy();
  expect(screen.getByText('Other bio')).toBeTruthy();
  expect(screen.getByRole('region', { name: 'Achievements for other' }).textContent).toBe('');
  expect(screen.getByText('Other category')).toBeTruthy();
  expect(screen.queryByText('Owner category')).toBeNull();
});

it('shows a public reader profile when reading statistics are unavailable', async () => {
  vi.spyOn(activeBooksStatisticApi, 'getActiveBooksStatistic').mockRejectedValueOnce(
    new Error('Statistics unavailable'),
  );
  mocks.profile.mockResolvedValue({
    data: {
      userById: {
        id: 'other',
        userName: 'Reader',
        description: '',
        subscribersCount: 0,
        subscriptionsCount: 0,
        isSubscribed: false,
      },
    },
  });
  render(
    <MemoryRouter initialEntries={['/profile?userId=other']}>
      <Profile />
    </MemoryRouter>,
  );
  expect(await screen.findByText('Reader')).toBeTruthy();
  expect(mocks.dna).not.toHaveBeenCalled();
  expect(screen.getByText('Подписаться')).toBeTruthy();
  expect(activeBooksStatisticApi.getActiveBooksStatistic).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('link', { name: 'Статистика' }));
  expect(await screen.findByText('Не удалось загрузить статистику.')).toBeTruthy();
  fireEvent.click(screen.getByText('Повторить'));
  await vi.waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  expect(activeBooksStatisticApi.getActiveBooksStatistic).toHaveBeenCalledTimes(2);
  expect(mocks.profile).toHaveBeenCalledTimes(1);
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
  mocks.subscribe.mockResolvedValue({ status: 200 });
  mocks.unsubscribe
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ status: 200 });
  render(
    <MemoryRouter initialEntries={['/profile?userId=other']}>
      <Profile />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByText('Подписаться'));
  fireEvent.click(await screen.findByText('Отписаться'));
  expect(screen.getByText(/4 подписчика/)).toBeTruthy();
  await vi.waitFor(() =>
    expect((screen.getByText('Отписаться') as HTMLButtonElement).disabled).toBe(false),
  );
  expect(screen.getByText(/4 подписчика/)).toBeTruthy();
  fireEvent.click(screen.getByText('Отписаться'));
  await screen.findByText('Подписаться');
  expect(screen.getByText(/3 подписчика/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: '3 подписчика' }));
  fireEvent.click(screen.getByText('Opened followers'));
  fireEvent.click(screen.getByRole('button', { name: '0 подписок' }));
  expect(screen.getByText('Opened following')).toBeTruthy();
});

it('shows owner controls and uploads a new avatar without changing text', async () => {
  mocks.profile.mockResolvedValue({
    data: {
      userById: {
        id: 'me',
        userName: 'Jane',
        firstName: 'Jane',
        lastName: 'Smith',
        description: 'Bio',
        subscribersCount: 0,
        subscriptionsCount: 0,
        isSubscribed: false,
      },
    },
  });
  mocks.update.mockResolvedValue({ status: 200 });
  const view = render(
    <MemoryRouter initialEntries={['/profile']}>
      <Profile />
    </MemoryRouter>,
  );
  await screen.findByText('Jane Smith');
  expect(screen.getAllByText('Bio')).toHaveLength(1);

  expect(screen.queryByText('О себе')).toBeNull();
  expect(screen.getByText('Редактировать профиль')).toBeTruthy();
  expect(screen.queryByText('ДНК читателя')).toBeNull();
  fireEvent.click(screen.getByRole('link', { name: 'Статистика' }));
  expect(await screen.findByText('ДНК читателя')).toBeTruthy();
  expect(mocks.dna).toHaveBeenCalledWith('/api/dna');
  const achievements = screen.getByRole('region', { name: 'Achievements for me' });
  expect(achievements.textContent).toBe('Manage badges');
  expect(
    screen.getByRole('button', { name: '0 подписок' }).compareDocumentPosition(achievements) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  fireEvent.click(screen.getByText('Редактировать профиль'));
  fireEvent.click(screen.getByText('Close editor'));
  const file = new File(['picture'], 'avatar.png', { type: 'image/png' });
  fireEvent.change(view.container.querySelector('input[type="file"]')!, {
    target: { files: [file] },
  });
  fireEvent.click(screen.getByText('Apply crop'));
  await vi.waitFor(() =>
    expect(mocks.update).toHaveBeenCalledWith('Jane', 'Bio', file, 'Jane', 'Smith'),
  );
  await vi.waitFor(() => expect(mocks.dispatch).toHaveBeenCalled());
});

it('does not replace another profile avatar when an earlier upload finishes', async () => {
  mocks.profile.mockImplementation(({ variables }) =>
    Promise.resolve({
      data: {
        userById: {
          id: variables.userId,
          userName: variables.userId === 'me' ? 'Jane' : 'Other',
          description: '',
          avatarDataBase64: variables.userId === 'me' ? 'owner' : 'other',
          subscribersCount: 0,
          subscriptionsCount: 0,
          isSubscribed: false,
        },
      },
    }),
  );
  let finish!: (result: { status: number }) => void;
  mocks.update.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const Navigate = () => {
    const navigate = useNavigate();

    return <button onClick={() => navigate('/profile?userId=other')}>Other profile</button>;
  };

  const view = render(
    <MemoryRouter initialEntries={['/profile']}>
      <Navigate />
      <Profile />
    </MemoryRouter>,
  );
  await screen.findByText('Jane');
  fireEvent.change(view.container.querySelector('input[type="file"]')!, {
    target: { files: [new File(['picture'], 'avatar.png', { type: 'image/png' })] },
  });
  fireEvent.click(screen.getByText('Apply crop'));
  await vi.waitFor(() => expect(mocks.update).toHaveBeenCalled());
  fireEvent.click(screen.getByText('Other profile'));
  await screen.findByText('Other');
  finish({ status: 200 });
  await vi.waitFor(() => expect(mocks.dispatch).toHaveBeenCalled());
  expect((screen.getByAltText('profile avatar') as HTMLImageElement).src).toContain('base64,other');
});

it('does not send avatar data after the session changes during file reading', async () => {
  mocks.profile.mockResolvedValue({
    data: {
      userById: {
        id: 'me',
        userName: 'Jane',
        description: 'Bio',
        subscribersCount: 0,
        subscriptionsCount: 0,
      },
    },
  });
  let pendingReader!: FileReader;
  vi.spyOn(FileReader.prototype, 'readAsDataURL').mockImplementation(function (this: FileReader) {
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- Capture the FileReader controlled by this test.
    pendingReader = this;
  });
  const view = render(
    <MemoryRouter initialEntries={['/profile']}>
      <Profile />
    </MemoryRouter>,
  );
  await screen.findByText('Jane');
  fireEvent.change(view.container.querySelector('input[type="file"]')!, {
    target: { files: [new File(['picture'], 'avatar.png', { type: 'image/png' })] },
  });
  fireEvent.click(screen.getByText('Apply crop'));
  advanceSessionGeneration();
  Object.defineProperty(pendingReader, 'result', { value: 'data:image/png;base64,cGljdHVyZQ==' });
  await act(async () => {
    pendingReader.onload?.(new ProgressEvent('load') as ProgressEvent<FileReader>);
  });
  expect(mocks.update).not.toHaveBeenCalled();
});

it('does not apply an upload response after the session changes', async () => {
  mocks.profile.mockResolvedValue({
    data: {
      userById: {
        id: 'me',
        userName: 'Jane',
        description: 'Bio',
        subscribersCount: 0,
        subscriptionsCount: 0,
      },
    },
  });
  let finish!: (result: { status: number }) => void;
  mocks.update.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  const view = render(
    <MemoryRouter initialEntries={['/profile']}>
      <Profile />
    </MemoryRouter>,
  );
  await screen.findByText('Jane');
  fireEvent.change(view.container.querySelector('input[type="file"]')!, {
    target: { files: [new File(['picture'], 'avatar.png', { type: 'image/png' })] },
  });
  fireEvent.click(screen.getByText('Apply crop'));
  await vi.waitFor(() => expect(mocks.update).toHaveBeenCalled());
  advanceSessionGeneration();
  await act(async () => finish({ status: 200 }));
  expect(mocks.dispatch).not.toHaveBeenCalled();
  expect(screen.queryByAltText('profile avatar')).toBeNull();
});
vi.mock('components/feed', () => ({ ProfilePosts: () => <p>Reader posts</p> }));

it('defers lower sections until proximity or keyboard focus and keeps them mounted', async () => {
  let intersect: IntersectionObserverCallback;
  const observe = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        intersect = callback;
      }
      observe = observe;
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  const calendar = vi.spyOn(activeBooksStatisticApi, 'getActiveBooksStatistic');
  mocks.profile.mockResolvedValue({ data: { userById: { id: 'me', userName: 'Reader' } } });
  const { container } = render(
    <MemoryRouter initialEntries={['/profile']}>
      <Profile />
    </MemoryRouter>,
  );
  await screen.findByText('Reader');
  expect(calendar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('link', { name: 'Статистика' }));
  expect(calendar).toHaveBeenCalledWith('me', true);
  expect(mocks.dna).not.toHaveBeenCalled();
  const dna = container.querySelector('#profile-dna')!;
  expect(observe).toHaveBeenCalledWith(dna);
  const notify = (isIntersecting: boolean) =>
    act(() =>
      intersect(
        [{ target: dna, isIntersecting } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
    );
  notify(true);
  await screen.findByText('ДНК читателя');
  notify(false);
  expect(mocks.dna).toHaveBeenCalledTimes(1);
  expect(screen.getByText('ДНК читателя')).toBeTruthy();
  const goals = container.querySelector('#profile-goals')!;
  expect(goals.getAttribute('tabindex')).toBe('0');
  fireEvent.focus(goals);
  expect(goals.hasAttribute('tabindex')).toBe(false);
});

it('keeps the reader selected across sections and publication filters', async () => {
  mocks.profile.mockResolvedValue({ data: { userById: { id: 'other', userName: 'Reader' } } });
  render(
    <MemoryRouter initialEntries={['/profile?userId=other']}>
      <Profile />
    </MemoryRouter>,
  );
  await screen.findByText('Latest activity');
  expect(screen.queryByText('All shelves')).toBeNull();
  expect(screen.queryByText('Reader posts')).toBeNull();
  const open = (name: string) => fireEvent.click(screen.getByRole('link', { name }));
  open('Книги');
  expect(screen.getByText('All shelves')).toBeTruthy();
  open('Публикации');
  expect(screen.getByText('Reader posts')).toBeTruthy();
  open('Отзывы');
  expect(screen.queryByText('Reader posts')).toBeNull();
  expect(screen.getByText('All reviews')).toBeTruthy();
  open('Цитаты');
  expect(screen.queryByText('All reviews')).toBeNull();
  expect(screen.getByText('All quotes')).toBeTruthy();
  open('Статистика');
  await screen.findByText('Активность чтения');
  expect(mocks.dna).not.toHaveBeenCalled();
  open('Обзор');
  expect(screen.getByText('Latest activity')).toBeTruthy();
  expect(mocks.profile).toHaveBeenCalledOnce();
});
