// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';
import { translate } from 'app/language';
import { afterEach, expect, it, vi } from 'vitest';
import { TimerButton, TimerProvider } from './index';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('api', () => ({ instanceAxios: api }));

const session = {
  id: 'session',
  activeBookId: 'book',
  title: 'Snow',
  paused: false,
  version: 1,
  elapsedSeconds: 65,
  startProgress: 0.1,
  progress: 0.2,
  paperPageCount: 200,
  bookUpdatedAt: '2026-12-17T12:00:00.123456Z',
};

afterEach(() => {
  cleanup();
  message.destroy();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it('restores one timer, pauses across tabs and finishes with the original page version', async () => {
  api.get.mockResolvedValueOnce({ data: session });
  const updated = vi.fn();
  window.addEventListener('reading-updated', updated, { once: true });
  const success = vi.spyOn(message, 'success');
  render(
    <TimerProvider>
      <TimerButton />
      <TimerButton activeBookId="book" />
    </TimerProvider>,
  );
  expect(await screen.findAllByText('01:05')).toHaveLength(2);
  expect(api.get).toHaveBeenCalledOnce();
  api.get.mockResolvedValueOnce({
    data: { ...session, version: 2, paused: true, elapsedSeconds: 70 },
  });
  fireEvent(window, new StorageEvent('storage', { key: 'reading-timer-changed' }));
  fireEvent.click((await screen.findAllByText('01:10'))[0]);
  expect(await screen.findByText(translate('Resume'))).toBeTruthy();
  const input = screen.getByLabelText(translate('Current page'));
  expect((input as HTMLInputElement).value).toBe('40');
  fireEvent.change(input, { target: { value: '210' } });
  const finish = screen.getByText(translate('Finish session')).closest('button')!;
  expect(finish.disabled).toBe(true);
  fireEvent.change(input, { target: { value: '80' } });
  api.post.mockResolvedValueOnce({ data: { ...session, progress: 0.4, elapsedSeconds: 3600 } });
  fireEvent.click(finish);
  await waitFor(() => expect(updated).toHaveBeenCalledOnce());
  expect(api.post).toHaveBeenCalledWith('/api/reader/timer/session/finish', null, {
    params: { version: 2, currentPage: 80, expectedUpdate: session.bookUpdatedAt },
  });
  expect(success.mock.calls[0][0]).toContain('60 ' + translate('pages/h'));
  expect(screen.getByRole('button', { name: translate('Start reading timer') })).toBeTruthy();
});

it('starts a digital timer and sends no page when the reader has saved its position', async () => {
  const digital = { ...session, paperPageCount: null };
  const flush = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  api.get.mockResolvedValue({ status: 204, data: '' });
  api.post.mockResolvedValue({ data: digital });
  vi.spyOn(message, 'warning');
  render(
    <TimerProvider>
      <TimerButton activeBookId="book" beforeFinish={flush} />
    </TimerProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: translate('Start reading timer') }));
  fireEvent.click(await screen.findByText('01:05'));
  const finish = await screen.findByText(translate('Finish session'));
  expect(screen.queryByLabelText(translate('Current page'))).toBeNull();
  fireEvent.click(finish);
  await waitFor(() => expect(message.warning).toHaveBeenCalledOnce());
  expect(api.post).toHaveBeenCalledOnce();
  fireEvent.click(finish);
  await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2));
  expect(api.post).toHaveBeenLastCalledWith('/api/reader/timer/session/finish', null, {
    params: { version: 1 },
  });
});

it('retains a failed finish and requires confirmation before applying it to a changed page', async () => {
  api.get
    .mockResolvedValueOnce({ data: session })
    .mockResolvedValue({ data: { ...session, progress: 0.3, bookUpdatedAt: 'new' } });
  api.post.mockRejectedValueOnce(new Error('conflict')).mockResolvedValueOnce({ data: session });
  render(
    <TimerProvider>
      <TimerButton />
    </TimerProvider>,
  );
  fireEvent.click(await screen.findByText('01:05'));
  const input = screen.getByLabelText(translate('Current page'));
  fireEvent.change(input, { target: { value: '80' } });
  fireEvent.click(screen.getByText(translate('Finish session')));
  const button = await screen.findByText(translate('Keep my page'));
  expect(input).toHaveProperty('value', '80');
  expect(screen.getByText(translate('Finish session')).closest('button')).toHaveProperty(
    'disabled',
    true,
  );
  fireEvent.click(button);
  fireEvent.click(screen.getByText(translate('Finish session')));
  await waitFor(() =>
    expect(api.post).toHaveBeenLastCalledWith('/api/reader/timer/session/finish', null, {
      params: { version: 1, currentPage: 80, expectedUpdate: 'new' },
    }),
  );
});
