// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { TelegramShare } from './components/common/TelegramShare';

vi.mock('./app/AppShell', () => ({ AppShell: () => null }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

it('returns from a shared post to the catalog without leaving Telegram', () => {
  const button = { show: vi.fn(), hide: vi.fn(), onClick: vi.fn(), offClick: vi.fn() };
  vi.stubGlobal('Telegram', { WebApp: { initData: 'launch', BackButton: button } });
  history.replaceState(null, '', '/post/shared');

  render(
    <BrowserRouter>
      <App />
    </BrowserRouter>,
  );
  expect(button.show).toHaveBeenCalledOnce();
  const back = button.onClick.mock.calls[0][0];
  act(() => back());
  expect(location.pathname).toBe('/books');
  expect(button.offClick).toHaveBeenCalledWith(back);
  expect(button.hide).toHaveBeenCalled();
});

it('opens the native share dialog with only a public ID', () => {
  const openTelegramLink = vi.fn();
  vi.stubGlobal('Telegram', { WebApp: { initData: 'private', openTelegramLink } });
  history.replaceState(null, '', '/profile?secret=private');

  render(<TelegramShare kind="profile" id="123" />);
  const share = screen.getByRole('link', { name: 'Поделиться профилем в Telegram' });
  fireEvent.click(share);
  expect(openTelegramLink).toHaveBeenCalledWith(share.getAttribute('href'));
  const url = new URL(openTelegramLink.mock.calls[0][0]);
  expect(url.searchParams.get('url')).toBe('https://t.me/BookActivityBot?startapp=profile_123');
});
