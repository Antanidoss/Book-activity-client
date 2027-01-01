// @vitest-environment jsdom
import { StrictMode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import TelegramBrowser from './TelegramBrowser';

const post = vi.hoisted(() => vi.fn());
vi.mock('api/instanceAxios', () => ({ instanceAxios: { post } }));

afterEach(() => {
  cleanup();
  post.mockReset();
  history.replaceState(null, '', '/');
});

it('exchanges only the protected request once and clears the fragment', async () => {
  history.replaceState(null, '', '/telegram#provider=Yandex&request=proof');
  post.mockRejectedValue(new Error('offline'));
  render(
    <StrictMode>
      <TelegramBrowser />
    </StrictMode>,
  );
  await screen.findByText(/Не удалось подтвердить вход/);
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith(
    '/user/external/Yandex/telegram',
    new URLSearchParams({ request: 'proof' }),
  );
  expect(location.hash).toBe('');
});

it('does not allow a framed page to request confirmation', async () => {
  vi.stubGlobal('self', {});
  try {
    history.replaceState(null, '', '/telegram?confirm=challenge');
    render(<TelegramBrowser />);
    await screen.findByText(/Не удалось подтвердить вход/);
    expect(post).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each([true, false])('requests explicit consent and handles confirm=%s', async (confirm) => {
  history.replaceState(null, '', '/telegram?confirm=challenge');
  post
    .mockResolvedValueOnce({ data: { userName: 'reader', telegram: '@name (123)', start: 'feed' } })
    .mockResolvedValueOnce({ status: 204 });
  render(
    <StrictMode>
      <TelegramBrowser />
    </StrictMode>,
  );
  await screen.findByText('@reader');
  expect(screen.getByText('@name (123)')).toBeTruthy();
  expect(post).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith('/user/telegram/browser', { nonce: 'challenge' });
  fireEvent.click(screen.getByRole('button', { name: confirm ? 'Связать аккаунты' : 'Отмена' }));
  const link = await screen.findByRole('link', { name: 'Вернуться в Telegram' });
  expect(link.getAttribute('href')).toBe('https://t.me/BookActivityBot?startapp=feed');
  await waitFor(() => expect(post).toHaveBeenCalledTimes(confirm ? 2 : 1));
  if (confirm)
    expect(post).toHaveBeenLastCalledWith('/user/telegram/browser', {
      nonce: 'challenge',
      confirm: true,
    });
});
