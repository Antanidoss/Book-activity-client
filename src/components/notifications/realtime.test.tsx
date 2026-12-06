// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  ApolloClient,
  ApolloProvider,
  ApolloLink,
  InMemoryCache,
  Observable,
} from '@apollo/client';

const mocks = vi.hoisted(() => ({ connect: vi.fn(), authenticated: true }));
vi.mock('store', () => ({
  commonSelectors: { initialized: 'init' },
  userSelectors: { userId: 'id', isAuthenticated: 'auth' },
  useAppSelector: (key: string) =>
    key === 'id'
      ? mocks.authenticated
        ? 'user'
        : undefined
      : key === 'init' || mocks.authenticated,
}));
vi.mock('common', () => ({ signalRUtil: { connectToUserNotificationHub: mocks.connect } }));
vi.mock('api', () => ({ notificationApi: {}, isBadStatusCode: () => false }));
vi.mock('react-router-dom', () => ({ Link: ({ children }: any) => <span>{children}</span> }));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  const List = Object.assign(
    ({ dataSource, renderItem }: any) => (
      <div>
        {dataSource.map((item: any) => (
          <div key={item.id}>{renderItem(item)}</div>
        ))}
      </div>
    ),
    { Item: Object.assign(Box, { Meta: ({ description }: any) => <div>{description}</div> }) },
  );

  return {
    Avatar: Box,
    Badge: Box,
    Button: Box,
    Empty: () => <div>No notifications</div>,
    Image: Box,
    Spin: () => <div>Loading</div>,
    Pagination: () => null,
    List,
    Popover: ({ content }: any) => <div>{content}</div>,
    Space: Box,
    Typography: { Text: Box },
    notification: { open: vi.fn() },
  };
});
import Notifications from './index';

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  mocks.authenticated = true;
});

it('requests a fresh snapshot when a live event arrives during initial loading', async () => {
  const responses: ((items: { id: string; description: string; fromUser: null }[]) => void)[] = [];
  let receive!: (data: object) => void;
  mocks.connect.mockImplementation((callback) => {
    receive = callback;

    return () => {};
  });
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink(
      () =>
        new Observable((observer) => {
          responses.push((items) => {
            observer.next({ data: { notifications: { totalCount: items.length, items } } });
            observer.complete();
          });
        }),
    ),
  });
  render(
    <ApolloProvider client={client}>
      <Notifications />
    </ApolloProvider>,
  );
  await vi.waitFor(() => expect(responses).toHaveLength(1));
  act(() => receive({ NotificationId: 'new', MessageNotification: 'New event' }));
  await vi.waitFor(() => expect(responses).toHaveLength(2));
  await act(async () => responses[1]([{ id: 'new', description: 'New event', fromUser: null }]));
  await screen.findByText('New event');
  await act(async () => responses[0]([]));
  expect(screen.getByText('New event')).toBeTruthy();
});

it('clears pending notification loading when the session ends', async () => {
  mocks.connect.mockReturnValue(() => {});
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink(() => new Observable(() => {})),
  });
  const view = () => (
    <ApolloProvider client={client}>
      <Notifications />
    </ApolloProvider>
  );
  const { rerender } = render(view());
  await screen.findByText('Loading');
  mocks.authenticated = false;
  rerender(view());
  expect(await screen.findByText('No notifications')).toBeTruthy();
});
