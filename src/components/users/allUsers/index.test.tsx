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
vi.mock('commonComponents', () => ({
  CustomSpin: () => <div>Loading</div>,
  SubUnsubButton: () => null,
}));
vi.mock('react-router-dom', () => ({ Link: ({ children }: any) => <div>{children}</div> }));
vi.mock('@ant-design/icons', () => ({ BookOutlined: () => null, CommentOutlined: () => null, UserOutlined: () => <span>Default avatar</span> }));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  return {
    Avatar: ({ src, icon, alt }: any) => src ? <img src={src} alt={alt} /> : icon,
    Empty: Box,
    Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>,
    Pagination: ({ current, total, pageSize, onChange }: any) => (
      <button disabled={current * pageSize >= total} onClick={() => onChange(current + 1)}>
        Next page
      </button>
    ),
    Typography: { Paragraph: Box, Title: Box },
  };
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

it('shows reader images and a fallback for missing avatars', async () => {
  mocks.get.mockResolvedValue({ data: { users: { totalCount: 2, items: [
    { id: '1', userName: 'First', avatarDataBase64: 'AQID' },
    { id: '2', userName: 'Second', avatarDataBase64: null },
  ] } } });
  render(<AllUsers />);
  expect((await screen.findByRole('img', { name: 'First' }) as HTMLImageElement).src).toBe('data:image/png;base64,AQID');
  expect(screen.getByText('Default avatar')).toBeTruthy();
});