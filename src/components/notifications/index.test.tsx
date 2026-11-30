// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ get: vi.fn(), connect: vi.fn(), disconnect: vi.fn() }));
vi.mock('@apollo/client', () => ({ useLazyQuery: () => [mocks.get] }));
vi.mock('query', () => ({ GET_NOTIFICATIONS: {} }));
vi.mock('api', () => ({ notificationApi: {}, isBadStatusCode: vi.fn() }));
vi.mock('store', () => ({ commonSelectors: { initialized: 'init' }, userSelectors: { userId: 'id', isAuthenticated: 'auth' }, useAppSelector: (key: string) => key === 'id' ? 'user' : true }));
vi.mock('common', () => ({ signalRUtil: { connectToUserNotificationHub: mocks.connect } }));
vi.mock('react-router-dom', () => ({ Link: ({ children }: any) => <div>{children}</div> }));
vi.mock('@ant-design/icons', () => ({ BellOutlined: () => null, CloseOutlined: () => null }));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  const List = ({ dataSource, renderItem }: any) => <div>{dataSource.map((item: any) => <div key={item.id}>{renderItem(item)}</div>)}</div>;
  List.Item = Object.assign(Box, { Meta: ({ description }: any) => <div>{description}</div> });
  return { Avatar: Box, Badge: Box, Button: Box, Empty: Box, Image: Box, List, Popover: ({ children, content }: any) => <div>{children}{content}</div>, Space: Box, Typography: { Text: Box }, notification: { open: vi.fn() } };
});
import Notifications from './index';
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it('keeps live notifications received before the initial list and disconnects on unmount', async () => {
  let received!: (item: object) => void;
  let resolve!: (value: object) => void;
  mocks.connect.mockImplementation((_id, callback) => { received = callback; return mocks.disconnect; });
  mocks.get.mockReturnValue(new Promise((done) => { resolve = done; }));
  const { unmount } = render(<Notifications />);
  act(() => received({ NotificationId: '1', MessageNotification: 'Live event' }));
  await act(async () => resolve({ data: { notifications: { items: [{ id: '1', description: 'Live event' }, { id: '2', description: 'Earlier event' }] } } }));
  expect(screen.getAllByText('Live event')).toHaveLength(1);
  expect(screen.getByText('Earlier event')).toBeTruthy();
  unmount();
  expect(mocks.disconnect).toHaveBeenCalledOnce();
});
