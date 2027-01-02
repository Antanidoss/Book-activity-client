// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  count: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
  remove: vi.fn(),
  open: vi.fn(),
  authenticated: true,
}));
vi.mock('@apollo/client', () => ({
  useLazyQuery: (query: string) => [query === 'count' ? mocks.count : mocks.get],
}));
vi.mock('query', () => ({ GET_NOTIFICATION_COUNT: 'count', GET_NOTIFICATIONS: 'page' }));
vi.mock('api', () => ({
  SERVER_ADDRESS: 'https://api.example/',
  notificationApi: { removeNotification: mocks.remove },
  isBadStatusCode: (status: number) => status > 204,
}));
vi.mock('store', () => ({
  commonSelectors: { initialized: 'init' },
  userSelectors: { userId: 'id', isAuthenticated: 'auth' },
  useAppSelector: (key: string) => (key === 'id' ? 'user' : mocks.authenticated),
}));
vi.mock('common', () => ({ signalRUtil: { connectToUserNotificationHub: mocks.connect } }));
vi.mock('react-router-dom', () => ({ Link: ({ children }: any) => <div>{children}</div> }));
vi.mock('@ant-design/icons', () => ({
  BellOutlined: () => null,
  DeleteOutlined: () => null,
  UserAddOutlined: () => null,
  HeartFilled: () => null,
  CommentOutlined: () => null,
  ReadOutlined: () => null,
  UserOutlined: () => <span>Default avatar</span>,
}));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  const alerts = { open: mocks.open };

  return {
    Avatar: ({ src, crossOrigin, icon, children }: any) =>
      src ? (
        <img src={src} crossOrigin={crossOrigin} alt="avatar" />
      ) : (
        <div>{children || icon}</div>
      ),
    Badge: ({ count, children }: any) => (
      <div>
        <span>Total: {count}</span>
        {children}
      </div>
    ),
    Button: ({ children, onClick, ...props }: any) => (
      <button aria-label={props['aria-label']} onClick={onClick}>
        {children}
      </button>
    ),
    Empty: ({ description }: any) => <span>{description}</span>,
    Image: ({ src }: any) => <img src={src} alt="avatar" />,
    Spin: () => <div>Loading</div>,
    Pagination: ({ current, total, pageSize, onChange }: any) => (
      <button disabled={current * pageSize >= total} onClick={() => onChange(current + 1)}>
        Next page
      </button>
    ),
    Popover: ({ children, content, open, onOpenChange }: any) => (
      <div>
        <div onClick={() => onOpenChange(!open)}>{children}</div>
        {open && content}
      </div>
    ),
    Space: Box,
    Typography: { Text: Box },
    notification: { useNotification: () => [alerts, null] },
  };
});
import Notifications from './index';

function toggleInbox() {
  fireEvent.click(screen.getByRole('button', { name: 'Уведомления' }));
}

mocks.count.mockResolvedValue({ data: { notifications: { totalCount: 0 } } });

afterEach(() => {
  cleanup();
  mocks.authenticated = true;
  vi.clearAllMocks();
});
it('shows the sender avatar or a default icon when no avatar is available', async () => {
  mocks.connect.mockReturnValue(mocks.disconnect);
  mocks.get.mockResolvedValue({
    data: {
      notifications: {
        totalCount: 3,
        items: [
          {
            id: '1',
            description: 'With avatar',
            fromUser: { id: 'a', avatarUrl: '/userNotification/a/avatar' },
          },
          { id: '2', description: 'Without avatar', fromUser: { id: 'b', avatarUrl: null } },
          { id: '3', description: 'Without sender', fromUser: null },
        ],
      },
    },
  });
  render(<Notifications />);
  toggleInbox();
  await screen.findByText('With avatar');
  const image = screen.getByAltText<HTMLImageElement>('avatar');
  expect(image.getAttribute('crossorigin')).toBe('use-credentials');
  expect(image.src).toBe('https://api.example/userNotification/a/avatar');
  expect(screen.getAllByText('Default avatar')).toHaveLength(2);
});
it('keeps live notifications received before the initial list and disconnects on unmount', async () => {
  let received!: (item: object) => void;
  let resolve!: (value: object) => void;
  mocks.connect.mockImplementation((callback) => {
    received = callback;

    return mocks.disconnect;
  });
  mocks.get.mockReturnValue(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const { unmount } = render(<Notifications />);
  toggleInbox();
  act(() => received({ NotificationId: '1', MessageNotification: 'Live event' }));
  await act(async () =>
    resolve({
      data: {
        notifications: {
          totalCount: 2,
          items: [
            { id: '1', description: 'Live event' },
            { id: '2', description: 'Earlier event' },
          ],
        },
      },
    }),
  );
  expect(screen.getAllByText('Live event')).toHaveLength(1);
  expect(screen.getByText('Earlier event')).toBeTruthy();
  unmount();
  expect(mocks.disconnect).toHaveBeenCalledOnce();
});
it('loads later notifications and reports the server total', async () => {
  mocks.connect.mockReturnValue(mocks.disconnect);
  mocks.get.mockImplementation((options) =>
    Promise.resolve({
      data: {
        notifications: {
          totalCount: 21,
          items: [
            {
              id: 'item',
              description:
                options?.variables?.skip === 20 ? 'Older notification' : 'Latest notification',
            },
          ],
        },
      },
    }),
  );
  render(<Notifications />);
  toggleInbox();
  await screen.findByText('Latest notification');
  expect(screen.getByText('Total: 21')).toBeTruthy();
  fireEvent.click(screen.getByText('Next page'));
  expect(await screen.findByText('Older notification')).toBeTruthy();
  expect(mocks.connect).toHaveBeenCalledOnce();
});
it('returns to an existing page after deleting the last notification on a page', async () => {
  mocks.connect.mockReturnValue(mocks.disconnect);
  mocks.remove.mockResolvedValue({ status: 200 });
  mocks.get
    .mockResolvedValueOnce({
      data: {
        notifications: { totalCount: 21, items: [{ id: 'first', description: 'First page' }] },
      },
    })
    .mockResolvedValueOnce({
      data: {
        notifications: { totalCount: 21, items: [{ id: 'last', description: 'Last page' }] },
      },
    })
    .mockResolvedValueOnce({ data: { notifications: { totalCount: 20, items: [] } } })
    .mockResolvedValueOnce({
      data: {
        notifications: { totalCount: 20, items: [{ id: 'first', description: 'First page' }] },
      },
    });
  render(<Notifications />);
  toggleInbox();
  await screen.findByText('First page');
  fireEvent.click(screen.getByText('Next page'));
  await screen.findByText('Last page');
  fireEvent.click(screen.getByRole('button', { name: 'Удалить уведомление' }));
  expect(await screen.findByText('First page')).toBeTruthy();
  expect(screen.getByText('Total: 20')).toBeTruthy();
});

it('retries a failed page and loads fresh details when reopened', async () => {
  mocks.connect.mockReturnValue(mocks.disconnect);
  mocks.get.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({
    data: { notifications: { totalCount: 1, items: [{ id: '1', description: 'Recovered' }] } },
  });
  render(<Notifications />);
  toggleInbox();
  fireEvent.click(await screen.findByRole('button', { name: 'Повторить' }));
  await screen.findByText('Recovered');
  toggleInbox();
  expect(mocks.count).toHaveBeenCalledOnce();
  toggleInbox();
  await screen.findByText('Recovered');
  expect(mocks.get).toHaveBeenCalledTimes(3);
});

it('opens an empty inbox on the first guest click without loading private data', async () => {
  mocks.authenticated = false;
  const { NotificationButton } = await import('./NotificationButton');
  render(<NotificationButton authenticated={false} />);
  toggleInbox();
  await screen.findByText('Уведомлений пока нет');
  expect(mocks.connect).not.toHaveBeenCalled();
  expect(mocks.count).not.toHaveBeenCalled();
  expect(mocks.get).not.toHaveBeenCalled();
});

it('shows an accessible notification button without visible text', async () => {
  mocks.connect.mockReturnValue(mocks.disconnect);
  mocks.get.mockResolvedValue({ data: { notifications: { totalCount: 0, items: [] } } });
  render(<Notifications />);
  const button = screen.getByRole('button', { name: 'Уведомления' });
  expect(button.textContent).toBe('');
  await screen.findByText('Total: 0');
  expect(mocks.get).not.toHaveBeenCalled();
});

it('shows the same sender and action for new subscriptions in live alerts', () => {
  mocks.connect.mockReturnValue(mocks.disconnect);
  render(<Notifications />);
  act(() =>
    mocks.connect.mock.calls[0][0]({
      NotificationId: 'n',
      FromUserId: 'a',
      MessageNotification: 'elena_reads has subscribed to you',
    }),
  );
  render(mocks.open.mock.calls[0][0].message);
  expect(screen.getByText('elena_reads')).toBeTruthy();
  expect(screen.getByText('Теперь среди ваших подписчиков')).toBeTruthy();
});
