// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({ query: vi.fn(), refetch: vi.fn() }));
vi.mock('@apollo/client', () => ({ useQuery: mocks.query }));
vi.mock('commonComponents', () => ({
  SubUnsubButton: ({ userId, isSubscription, subscribeToUser, unsubscribeUser }: any) => (
    <button onClick={() => (isSubscription ? unsubscribeUser(userId) : subscribeToUser(userId))}>
      {isSubscription ? 'Отписаться' : 'Подписаться'} {userId}
    </button>
  ),
}));
vi.mock('query', () => ({ GET_FOLLOW_USERS: 'followUsers' }));
vi.mock('common', () => ({ ROUT_PAGE_NAME: { USER_PROFILE: '/profile' } }));
vi.mock('antd', () => ({
  Avatar: () => null,
  Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>,
  Empty: ({ description }: any) => <div>{description}</div>,
  Modal: ({ children, title }: any) => (
    <div>
      {title}
      {children}
    </div>
  ),
  Pagination: ({ onChange }: any) => <button onClick={() => onChange(2)}>Next</button>,
  Space: ({ children }: any) => <div>{children}</div>,
}));
import FollowUsers from './FollowUsers';

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('loads the requested direction, links readers and requests the next page', () => {
  mocks.query.mockReturnValue({
    data: { followUsers: { items: [{ id: 'reader', userName: 'Jane' }], totalCount: 21 } },
  });
  const onClose = vi.fn();
  render(
    <MemoryRouter>
      <FollowUsers changeSubscription={vi.fn()} userId="owner" list="followers" onClose={onClose} />
    </MemoryRouter>,
  );
  expect(mocks.query.mock.calls[0][1].variables).toEqual({
    userId: 'owner',
    followers: true,
    skip: 0,
    take: 20,
  });
  expect(screen.getByText('Jane').closest('a')?.getAttribute('href')).toBe(
    '/profile?userId=reader',
  );
  fireEvent.click(screen.getByText('Next'));
  expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(20);
  fireEvent.click(screen.getByText('Jane'));
  expect(onClose).toHaveBeenCalled();
});

it('shows empty and failed requests with a retry', () => {
  mocks.query
    .mockReturnValueOnce({ data: { followUsers: { items: [], totalCount: 0 } } })
    .mockReturnValue({ error: new Error('offline'), refetch: mocks.refetch });
  const view = render(
    <MemoryRouter>
      <FollowUsers
        changeSubscription={vi.fn()}
        userId="owner"
        list="following"
        onClose={() => {}}
      />
    </MemoryRouter>,
  );
  expect(mocks.query.mock.calls[0][1].variables.followers).toBe(false);
  expect(screen.getByText('Читатели не найдены')).toBeTruthy();
  view.rerender(
    <MemoryRouter>
      <FollowUsers
        changeSubscription={vi.fn()}
        userId="owner"
        list="following"
        onClose={() => {}}
      />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Повторить'));
  expect(mocks.refetch).toHaveBeenCalled();
});

it('keeps pagination available when a page becomes empty', () => {
  mocks.query.mockReturnValue({ data: { followUsers: { items: [], totalCount: 20 } } });
  render(
    <MemoryRouter>
      <FollowUsers
        changeSubscription={vi.fn()}
        userId="owner"
        list="followers"
        onClose={() => {}}
      />
    </MemoryRouter>,
  );
  expect(screen.getByText('Читатели не найдены')).toBeTruthy();
  expect(screen.getByText('Next')).toBeTruthy();
});

it('updates the chosen reader after success and hides the action for the current user', async () => {
  const previous = {
    followUsers: {
      items: [
        { id: 'me', userName: 'Me', isSubscribed: false },
        { id: 'reader', userName: 'Jane', isSubscribed: false },
      ],
      totalCount: 2,
    },
  };
  const updateQuery = vi.fn();
  const changeSubscription = vi.fn().mockResolvedValue(true);
  mocks.query.mockReturnValue({ data: previous, updateQuery });
  render(
    <MemoryRouter>
      <FollowUsers
        userId="owner"
        list="followers"
        currentUserId="me"
        changeSubscription={changeSubscription}
        onClose={() => {}}
      />
    </MemoryRouter>,
  );
  expect(screen.queryByText('Subscribe me')).toBeNull();
  fireEvent.click(screen.getByText('Подписаться reader'));
  await waitFor(() => expect(updateQuery).toHaveBeenCalled());
  expect(changeSubscription).toHaveBeenCalledWith('reader', true);
  expect(updateQuery.mock.calls[0][0](previous).followUsers.items[1].isSubscribed).toBe(true);
});

it('keeps the subscription state when the request fails', async () => {
  const updateQuery = vi.fn();
  const changeSubscription = vi.fn().mockResolvedValue(false);
  mocks.query.mockReturnValue({
    data: {
      followUsers: {
        items: [{ id: 'reader', userName: 'Jane', isSubscribed: true }],
        totalCount: 1,
      },
    },
    updateQuery,
  });
  render(
    <MemoryRouter>
      <FollowUsers
        userId="owner"
        list="following"
        changeSubscription={changeSubscription}
        onClose={() => {}}
      />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Отписаться reader'));
  await waitFor(() => expect(changeSubscription).toHaveBeenCalledWith('reader', false));
  expect(updateQuery).not.toHaveBeenCalled();
});

it('refreshes the current user following list after unsubscribe', async () => {
  mocks.query.mockImplementation(() => {
    const [data, setData] = React.useState({
      followUsers: {
        items: [{ id: 'reader', userName: 'Jane', isSubscribed: true }],
        totalCount: 1,
      },
    });

    return { data, refetch: async () => setData({ followUsers: { items: [], totalCount: 0 } }) };
  });
  render(
    <MemoryRouter>
      <FollowUsers
        userId="me"
        list="following"
        currentUserId="me"
        changeSubscription={vi.fn().mockResolvedValue(true)}
        onClose={() => {}}
      />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Отписаться reader'));
  await waitFor(() => expect(screen.queryByText('Jane')).toBeNull());
  expect(screen.getByText('Читатели не найдены')).toBeTruthy();
  expect(screen.queryByText('Next')).toBeNull();
});

it('returns to the previous page after removing its last following', async () => {
  mocks.query.mockReturnValue({
    data: {
      followUsers: {
        items: [{ id: 'reader', userName: 'Jane', isSubscribed: true }],
        totalCount: 21,
      },
    },
    updateQuery: vi.fn(),
    refetch: mocks.refetch,
  });
  render(
    <MemoryRouter>
      <FollowUsers
        userId="me"
        list="following"
        currentUserId="me"
        changeSubscription={vi.fn().mockResolvedValue(true)}
        onClose={() => {}}
      />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Next'));
  expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(20);
  fireEvent.click(screen.getByText('Отписаться reader'));
  await waitFor(() => expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(0));
});

it.each(['followers', 'following'] as const)(
  'returns to the last available page when %s shrink elsewhere',
  async (list) => {
    let shrunk = false;
    mocks.query.mockImplementation((_query, options) => {
      if (options.variables.skip === 20) shrunk = true;

      return {
        data: {
          followUsers: {
            items: options.variables.skip === 0 ? [{ id: 'reader', userName: 'Jane' }] : [],
            totalCount: shrunk ? 20 : 21,
          },
        },
      };
    });
    render(
      <MemoryRouter>
        <FollowUsers userId="owner" list={list} changeSubscription={vi.fn()} onClose={() => {}} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('Next'));
    await waitFor(() => expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(0));
    expect(screen.getByText('Jane')).toBeTruthy();
  },
);

it('returns to page one when the list becomes empty', async () => {
  mocks.query.mockImplementation((_query, options) => ({
    data: {
      followUsers: {
        items: options.variables.skip === 0 ? [{ id: 'reader', userName: 'Jane' }] : [],
        totalCount: options.variables.skip === 0 ? 21 : 0,
      },
    },
  }));
  render(
    <MemoryRouter>
      <FollowUsers
        userId="owner"
        list="followers"
        changeSubscription={vi.fn()}
        onClose={() => {}}
      />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Next'));
  await waitFor(() => expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(0));
});

it.each(['user', 'direction'])('starts on page one after changing %s', async (change) => {
  mocks.query.mockReturnValue({
    data: { followUsers: { items: [{ id: 'reader', userName: 'Jane' }], totalCount: 41 } },
  });
  const props = {
    userId: 'owner',
    list: 'followers' as const,
    changeSubscription: vi.fn(),
    onClose: () => {},
  };
  const view = render(
    <MemoryRouter>
      <FollowUsers {...props} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Next'));
  expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(20);
  view.rerender(
    <MemoryRouter>
      <FollowUsers
        {...props}
        userId={change === 'user' ? 'other' : 'owner'}
        list={change === 'direction' ? 'following' : 'followers'}
      />
    </MemoryRouter>,
  );
  await waitFor(() => expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(0));
});

it('keeps retry available when a later page fails', () => {
  mocks.query.mockImplementation((_query, options) =>
    options.variables.skip === 20
      ? {
          data: { followUsers: { items: [], totalCount: 0 } },
          error: new Error('offline'),
          refetch: mocks.refetch,
        }
      : { data: { followUsers: { items: [{ id: 'reader', userName: 'Jane' }], totalCount: 21 } } },
  );
  render(
    <MemoryRouter>
      <FollowUsers
        userId="owner"
        list="followers"
        changeSubscription={vi.fn()}
        onClose={() => {}}
      />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Next'));
  fireEvent.click(screen.getByText('Повторить'));
  expect(mocks.refetch).toHaveBeenCalled();
});
