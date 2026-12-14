// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  connect: vi.fn(),
  disconnect: vi.fn(),
  remove: vi.fn(),
}));
vi.mock('@apollo/client', () => ({ useLazyQuery: () => [mocks.get] }));
vi.mock('query', () => ({ GET_NOTIFICATIONS: {} }));
vi.mock('api', () => ({
  notificationApi: { removeNotification: mocks.remove },
  isBadStatusCode: (status: number) => status > 204,
}));
vi.mock('store', () => ({
  commonSelectors: { initialized: 'init' },
  userSelectors: { userId: 'id', isAuthenticated: 'auth' },
  useAppSelector: (key: string) => (key === 'id' ? 'user' : true),
}));
vi.mock('common', () => ({ signalRUtil: { connectToUserNotificationHub: mocks.connect } }));
vi.mock('react-router-dom', () => ({ Link: ({ children }: any) => <div>{children}</div> }));
vi.mock('@ant-design/icons', () => ({
  BellOutlined: () => null,
  CloseOutlined: () => null,
  UserOutlined: () => <span>Default avatar</span>,
}));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  const List = ({ dataSource, renderItem }: any) => (
    <div>
      {dataSource.map((item: any) => (
        <div key={item.id}>{renderItem(item)}</div>
      ))}
    </div>
  );
  List.Item = Object.assign(
    ({ children, actions }: any) => (
      <div>
        {children}
        {actions}
      </div>
    ),
    {
      Meta: ({ avatar, description }: any) => (
        <div>
          {avatar}
          {description}
        </div>
      ),
    },
  );

  return {
    Avatar: ({ src, icon, children }: any) =>
      src ? <img src={src} alt="avatar" /> : <div>{children || icon}</div>,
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
    Empty: Box,
    Image: ({ src }: any) => <img src={src} alt="avatar" />,
    Spin: () => <div>Loading</div>,
    Pagination: ({ current, total, pageSize, onChange }: any) => (
      <button disabled={current * pageSize >= total} onClick={() => onChange(current + 1)}>
        Next page
      </button>
    ),
    List,
    Popover: ({ children, content }: any) => (
      <div>
        {children}
        {content}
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
  vi.clearAllMocks();
});
it('shows the sender avatar or a default icon when no avatar is available', async () => {
  mocks.connect.mockReturnValue(mocks.disconnect);
  mocks.get.mockResolvedValue({
    data: {
      notifications: {
        totalCount: 3,
        items: [
          { id: '1', description: 'With avatar', fromUser: { id: 'a', avatarDataBase64: 'AQID' } },
          { id: '2', description: 'Without avatar', fromUser: { id: 'b', avatarDataBase64: null } },
          { id: '3', description: 'Without sender', fromUser: null },
        ],
      },
    },
  });
  render(<Notifications />);
  await screen.findByText('With avatar');
  expect(screen.getAllByRole('img', { name: 'avatar' })).toHaveLength(1);
  expect((screen.getByRole('img', { name: 'avatar' }) as HTMLImageElement).src).toBe(
    'data:image/png;base64,AQID',
  );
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
  await screen.findByText('First page');
  fireEvent.click(screen.getByText('Next page'));
  await screen.findByText('Last page');
  fireEvent.click(screen.getByRole('button', { name: 'Удалить уведомление' }));
  expect(await screen.findByText('First page')).toBeTruthy();
  expect(screen.getByText('Total: 20')).toBeTruthy();
});

it('shows an accessible notification button without visible text', async () => {
  mocks.connect.mockReturnValue(mocks.disconnect);
  mocks.get.mockResolvedValue({ data: { notifications: { totalCount: 0, items: [] } } });
  render(<Notifications />);
  const button = screen.getByRole('button', { name: 'Уведомления' });
  expect(button.textContent).toBe('');
  await screen.findByText('Total: 0');
});
