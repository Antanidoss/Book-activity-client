// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ get: vi.fn(), subscribe: vi.fn(), unsubscribe: vi.fn() }));
vi.mock('@apollo/client', () => ({ useLazyQuery: () => [mocks.get] }));
vi.mock('query', () => ({ GET_USERS: {} }));
vi.mock('store', () => ({ userSelectors: { userId: 'id' }, useAppSelector: () => undefined }));
vi.mock('api', () => ({
  userApi: { subscribeToUser: mocks.subscribe, unsubscribeUser: mocks.unsubscribe },
  isBadStatusCode: (status: number) => status > 204,
}));
vi.mock('common', () => ({ ROUT_PAGE_NAME: {} }));
vi.mock('commonComponents', () => ({
  CustomSpin: () => <div>Loading</div>,
  SubUnsubButton: ({ userId, isSubscription, subscribeToUser, unsubscribeUser }: any) => (
    <button onClick={() => (isSubscription ? unsubscribeUser(userId) : subscribeToUser(userId))}>
      {isSubscription ? 'Unsubscribe' : 'Subscribe'} {userId}
    </button>
  ),
}));
vi.mock('react-router-dom', () => ({ Link: ({ children }: any) => <div>{children}</div> }));
vi.mock('@ant-design/icons', () => ({
  BookOutlined: () => null,
  CommentOutlined: () => null,
  UserOutlined: () => <span>Default avatar</span>,
}));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;

  return {
    Avatar: ({ src, icon, alt }: any) => (src ? <img src={src} alt={alt} /> : icon),
    Empty: Box,
    Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>,
    Input: {
      Search: ({ onSearch, ...props }: any) => (
        <input
          aria-label={props['aria-label']}
          onKeyDown={(e: any) => {
            if (e.key === 'Enter') onSearch(e.currentTarget.value);
          }}
        />
      ),
    },
    Pagination: ({ current, total, pageSize, onChange }: any) => (
      <button disabled={current * pageSize >= total} onClick={() => onChange(current + 1)}>
        Next page
      </button>
    ),
    Typography: { Paragraph: Box, Title: Box },
  };
});
it('applies both searches on the first page', async () => {
  mocks.get.mockResolvedValue({
    data: { users: { totalCount: 21, items: [{ id: '1', userName: 'Reader' }] } },
  });
  render(<AllUsers />);
  await screen.findByText('Reader');
  fireEvent.click(screen.getByText('Next page'));
  await screen.findByText('Reader');
  const name = screen.getByLabelText('Search readers by name or nickname');
  fireEvent.change(name, { target: { value: 'Ann' } });
  fireEvent.keyDown(name, { key: 'Enter' });
  const book = screen.getByLabelText('Search by completed book');
  fireEvent.change(book, { target: { value: 'Dune' } });
  fireEvent.keyDown(book, { key: 'Enter' });
  await vi.waitFor(() =>
    expect(mocks.get).toHaveBeenLastCalledWith(
      expect.objectContaining({
        variables: expect.objectContaining({ skip: 0, name: 'Ann', completedBook: 'Dune' }),
      }),
    ),
  );
});
import AllUsers from './index';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
it('offers retry when the user list fails to load', async () => {
  mocks.get
    .mockResolvedValueOnce({ error: new Error('offline') })
    .mockResolvedValueOnce({ data: { users: { items: [] } } });
  render(<AllUsers />);
  await screen.findByText('Could not load readers.');
  fireEvent.click(screen.getByText('Try again'));
  expect(await screen.findByText('Meet other readers')).toBeTruthy();
});
it('loads readers beyond the first page', async () => {
  mocks.get.mockImplementation((options) =>
    Promise.resolve({
      data: {
        users: {
          totalCount: 21,
          items: [
            {
              id: 'reader',
              userName: options?.variables?.skip === 20 ? 'Later reader' : 'First reader',
              activeBookCount: 0,
              bookOpinionCount: 0,
            },
          ],
        },
      },
    }),
  );
  render(<AllUsers />);
  await screen.findByText('First reader');
  fireEvent.click(screen.getByText('Next page'));
  expect(await screen.findByText('Later reader')).toBeTruthy();
});

it.each([20, 0])('returns to an existing page when results shrink to %s', async (remaining) => {
  let shrunk = false;
  mocks.get.mockImplementation(({ variables }) => {
    if (variables.skip === 20) shrunk = true;

    return Promise.resolve({
      data: {
        users: {
          totalCount: shrunk ? remaining : 21,
          items:
            variables.skip === 0 && (!shrunk || remaining) ? [{ id: '1', userName: 'Reader' }] : [],
        },
      },
    });
  });
  render(<AllUsers />);
  await screen.findByText('Reader');
  fireEvent.click(screen.getByText('Next page'));
  await vi.waitFor(() =>
    expect(mocks.get).toHaveBeenLastCalledWith(
      expect.objectContaining({ variables: expect.objectContaining({ skip: 0 }) }),
    ),
  );
  if (remaining) expect(await screen.findByText('Reader')).toBeTruthy();
  expect(mocks.get).toHaveBeenCalledTimes(3);
});

it('ignores a stale page response after changing the search', async () => {
  let finishOld!: (value: unknown) => void;
  mocks.get.mockImplementation(({ variables }) =>
    variables.skip === 20
      ? new Promise((resolve) => {
          finishOld = resolve;
        })
      : Promise.resolve({
          data: {
            users: { totalCount: 21, items: [{ id: '1', userName: variables.name || 'Initial' }] },
          },
        }),
  );
  render(<AllUsers />);
  await screen.findByText('Initial');
  fireEvent.click(screen.getByText('Next page'));
  await vi.waitFor(() => expect(finishOld).toBeTypeOf('function'));
  const name = screen.getByLabelText('Search readers by name or nickname');
  fireEvent.change(name, { target: { value: 'Ann' } });
  fireEvent.keyDown(name, { key: 'Enter' });
  await screen.findByText('Ann');
  finishOld({ data: { users: { totalCount: 0, items: [] } } });
  await vi.waitFor(() => expect(screen.getByText('Ann')).toBeTruthy());
  expect(mocks.get).toHaveBeenCalledTimes(3);
});

it('shows reader images and a fallback for missing avatars', async () => {
  mocks.get.mockResolvedValue({
    data: {
      users: {
        totalCount: 2,
        items: [
          { id: '1', userName: 'First', avatarDataBase64: 'AQID' },
          { id: '2', userName: 'Second', avatarDataBase64: null },
        ],
      },
    },
  });
  render(<AllUsers />);
  expect(((await screen.findByRole('img', { name: 'First' })) as HTMLImageElement).src).toBe(
    'data:image/png;base64,AQID',
  );
  expect(screen.getByText('Default avatar')).toBeTruthy();
});

it('shows the number of completed books', async () => {
  mocks.get.mockResolvedValue({
    data: {
      users: {
        totalCount: 1,
        items: [
          {
            id: '1',
            userName: 'Reader',
            completedBookCount: 2,
            activeBookCount: 3,
            bookOpinionCount: 0,
          },
        ],
      },
    },
  });
  render(<AllUsers />);
  expect(await screen.findByText('2 books read')).toBeTruthy();
  expect(screen.queryByText('3 active books')).toBeNull();
});

it('shows and updates the current reader’s subscriptions independently of followers', async () => {
  mocks.get.mockResolvedValue({
    data: {
      users: {
        totalCount: 2,
        items: [
          { id: '1', userName: 'Following', isSubscribed: true, isSubscription: false },
          { id: '2', userName: 'Follower', isSubscribed: false, isSubscription: true },
        ],
      },
    },
  });
  mocks.unsubscribe.mockResolvedValue({ status: 200 });
  mocks.subscribe.mockResolvedValue({ status: 200 });
  render(<AllUsers />);
  fireEvent.click(await screen.findByText('Unsubscribe 1'));
  await screen.findByText('Subscribe 1');
  fireEvent.click(screen.getByText('Subscribe 2'));
  await screen.findByText('Unsubscribe 2');
  expect(mocks.unsubscribe).toHaveBeenCalledWith('1');
  expect(mocks.subscribe).toHaveBeenCalledWith('2');
});
