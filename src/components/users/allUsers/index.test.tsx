// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@apollo/client', () => ({ useLazyQuery: () => [mocks.get] }));
vi.mock('query', () => ({ GET_USERS: {} }));
vi.mock('store', () => ({ userSelectors: { userId: 'id' }, useAppSelector: () => undefined }));
vi.mock('api', () => ({ userApi: {}, isBadStatusCode: vi.fn() }));
vi.mock('common', () => ({ ROUT_PAGE_NAME: {} }));
vi.mock('commonComponents', () => ({ CustomSpin: () => <div>Loading</div>, SubUnsubButton: () => null }));
vi.mock('react-router-dom', () => ({ Link: ({ children }: any) => <div>{children}</div> }));
vi.mock('@ant-design/icons', () => ({ BookOutlined: () => null, CommentOutlined: () => null }));
vi.mock('antd', () => { const Box = ({ children }: any) => <div>{children}</div>; return { Empty: Box, Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>, Typography: { Paragraph: Box, Title: Box } }; });
import AllUsers from './index';
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it('offers retry when the user list fails to load', async () => {
  mocks.get.mockResolvedValueOnce({ error: new Error('offline') }).mockResolvedValueOnce({ data: { users: { items: [] } } });
  render(<AllUsers />);
  await screen.findByText('Could not load readers.');
  fireEvent.click(screen.getByText('Try again'));
  expect(await screen.findByText('Meet other readers')).toBeTruthy();
});
