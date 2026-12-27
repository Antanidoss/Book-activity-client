// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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
    Badge: ({ count }: any) => <div>Total: {count}</div>,
    Button: Box,
    Empty: () => <div>No notifications</div>,
    Image: Box,
    Spin: () => <div>Loading</div>,
    Pagination: () => null,
    List,
    Popover: ({ content, open, onOpenChange, children }: any) => (
      <div>
        <button onClick={() => onOpenChange(!open)}>Toggle</button>
        {children}
        {open && content}
      </div>
    ),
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

it('refreshes only the badge while closed and requests details only while open', async () => {
  const queries: string[] = [];
  const responses: ((items: { id: string; description: string; fromUser: null }[]) => void)[] = [];
  let receive!: (data: object) => void;
  mocks.connect.mockImplementation((callback) => {
    receive = callback;

    return () => {};
  });
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink(
      (operation) =>
        new Observable((observer) => {
          queries.push(operation.query.loc!.source.body);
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
  await screen.findByText('Total: 1');
  await act(async () => responses[0]([]));
  expect(screen.getByText('Total: 1')).toBeTruthy();
  for (const query of queries) {
    expect(query).toContain('totalCount');
    expect(query).not.toMatch(/items|description|fromUser|avatar/i);
  }

  fireEvent.click(screen.getByText('Toggle'));
  await vi.waitFor(() => expect(responses).toHaveLength(3));
  expect(queries[2]).toContain('avatarUrl');
  expect(queries[2]).not.toContain('avatarDataBase64');
  act(() => receive({ NotificationId: 'new', MessageNotification: 'New event' }));
  await vi.waitFor(() => expect(responses).toHaveLength(4));
  expect(queries[3]).toBe(queries[2]);
  await act(async () => responses[3]([{ id: 'new', description: 'New event', fromUser: null }]));
  await screen.findByText('New event');
  await act(async () => responses[2]([]));
  expect(screen.getByText('New event')).toBeTruthy();
  fireEvent.click(screen.getByText('Toggle'));
  act(() => receive({ NotificationId: 'next', MessageNotification: 'Another event' }));
  await vi.waitFor(() => expect(responses).toHaveLength(5));
  expect(queries[4]).toBe(queries[0]);
  expect(mocks.connect).toHaveBeenCalledOnce();
});

it('requests only the count on sign-in even if the guest had opened the bell', async () => {
  mocks.authenticated = false;
  mocks.connect.mockReturnValue(() => {});
  const operations: string[] = [];
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink((operation) => {
      operations.push(operation.operationName);

      return new Observable(() => {});
    }),
  });
  const view = () => (
    <ApolloProvider client={client}>
      <Notifications />
    </ApolloProvider>
  );
  const { rerender } = render(view());
  fireEvent.click(screen.getByText('Toggle'));
  expect(operations).toEqual([]);
  expect(mocks.connect).not.toHaveBeenCalled();
  mocks.authenticated = true;
  rerender(view());
  await vi.waitFor(() => expect(operations).toEqual(['NotificationCount']));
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
  fireEvent.click(screen.getByText('Toggle'));
  await screen.findByText('Loading');
  mocks.authenticated = false;
  rerender(view());
  expect(screen.queryByText('Loading')).toBeNull();
  expect(screen.getByText('Total: 0')).toBeTruthy();
});
