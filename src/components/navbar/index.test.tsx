// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mocks = vi.hoisted(() => ({ user: null as any, logout: vi.fn() }));
vi.mock('store', () => ({ userSelectors: { curUser: 'user' }, useAppSelector: () => mocks.user }));
vi.mock('api', () => ({ userApi: { logout: mocks.logout } }));
vi.mock('app/language', () => ({ useLanguage: () => ({ language: 'en' }) }));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;

  return {
    Avatar: Box,
    Image: Box,
    Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>,
    Menu: ({ items }: any) => (
      <nav>
        {items.filter(Boolean).map((item: any) => (
          <span key={item.key}>{item.label}</span>
        ))}
      </nav>
    ),
  };
});
import Navbar from './index';

afterEach(() => {
  cleanup();
  mocks.user = null;
  mocks.logout.mockReset();
});

it('shows settings for the signed-in user', () => {
  mocks.user = { id: 'me', userName: 'Jane', avatarImage: null, roles: [] };
  render(
    <MemoryRouter initialEntries={['/books']}>
      <Navbar />
    </MemoryRouter>,
  );
  expect(screen.getByText('Settings')).toBeTruthy();
  expect(screen.queryByText('Account menu')).toBeNull();
});

it('opens the owner profile from the account card and closes mobile navigation', () => {
  mocks.user = { id: 'me', userName: 'Jane', avatarImage: null, roles: [] };
  const onNavigate = vi.fn();
  render(
    <MemoryRouter initialEntries={['/books']}>
      <Navbar onNavigate={onNavigate} />
      <Routes>
        <Route path="/profile" element={<div>My profile page</div>} />
      </Routes>
    </MemoryRouter>,
  );
  const link = screen.getByRole('link', { name: /profile/i });
  expect(link.getAttribute('href')).toBe('/profile');
  expect(screen.queryByText('Profile')).toBeNull();
  fireEvent.click(link);
  expect(screen.getByText('My profile page')).toBeTruthy();
  expect(onNavigate).toHaveBeenCalledOnce();
});

it('keeps the sign-in menu item for guests without linking to a profile', () => {
  render(
    <MemoryRouter>
      <Navbar />
    </MemoryRouter>,
  );
  expect(screen.queryByRole('link', { name: /profile/i })).toBeNull();
  expect(screen.getByText('Login')).toBeTruthy();
});
