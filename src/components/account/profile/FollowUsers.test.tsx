// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({ query: vi.fn(), refetch: vi.fn() }));
vi.mock('@apollo/client', () => ({ useQuery: mocks.query }));
vi.mock('query', () => ({ GET_FOLLOW_USERS: 'followUsers' }));
vi.mock('common', () => ({ ROUT_PAGE_NAME: { USER_PROFILE: '/profile' } }));
vi.mock('antd', () => ({
  Avatar: () => null,
  Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>,
  Empty: ({ description }: any) => <div>{description}</div>,
  Modal: ({ children, title }: any) => <div>{title}{children}</div>,
  Pagination: ({ onChange }: any) => <button onClick={() => onChange(2)}>Next</button>,
  Space: ({ children }: any) => <div>{children}</div>,
}));
import FollowUsers from './FollowUsers';

afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('loads the requested direction, links readers and requests the next page', () => {
  mocks.query.mockReturnValue({ data: { followUsers: { items: [{ id: 'reader', userName: 'Jane' }], totalCount: 21 } } });
  const onClose = vi.fn();
  render(<MemoryRouter><FollowUsers userId="owner" list="followers" onClose={onClose} /></MemoryRouter>);
  expect(mocks.query.mock.calls[0][1].variables).toEqual({ userId: 'owner', followers: true, skip: 0, take: 20 });
  expect(screen.getByText('Jane').closest('a')?.getAttribute('href')).toBe('/profile?userId=reader');
  fireEvent.click(screen.getByText('Next'));
  expect(mocks.query.mock.calls.at(-1)?.[1].variables.skip).toBe(20);
  fireEvent.click(screen.getByText('Jane'));
  expect(onClose).toHaveBeenCalled();
});

it('shows empty and failed requests with a retry', () => {
  mocks.query.mockReturnValueOnce({ data: { followUsers: { items: [], totalCount: 0 } } })
    .mockReturnValue({ error: new Error('offline'), refetch: mocks.refetch });
  const view = render(<MemoryRouter><FollowUsers userId="owner" list="following" onClose={() => {}} /></MemoryRouter>);
  expect(mocks.query.mock.calls[0][1].variables.followers).toBe(false);
  expect(screen.getByText('No readers found')).toBeTruthy();
  view.rerender(<MemoryRouter><FollowUsers userId="owner" list="following" onClose={() => {}} /></MemoryRouter>);
  fireEvent.click(screen.getByText('Try again'));
  expect(mocks.refetch).toHaveBeenCalled();
});

it('keeps pagination available when a page becomes empty', () => {
  mocks.query.mockReturnValue({ data: { followUsers: { items: [], totalCount: 20 } } });
  render(<MemoryRouter><FollowUsers userId="owner" list="followers" onClose={() => {}} /></MemoryRouter>);
  expect(screen.getByText('No readers found')).toBeTruthy();
  expect(screen.getByText('Next')).toBeTruthy();
});
