// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';
import { translate } from 'app/language';
import { afterEach, expect, it, vi } from 'vitest';
import { ReaderActivity, type ReaderActivityState, TimerButton, TimerProvider } from './index';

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
  vi.useRealTimers();
  message.destroy();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it('coalesces focus, retries errors and always checks explicit progress changes', async () => {
  api.get.mockRejectedValueOnce(new Error()).mockResolvedValue({ data: session });
  render(
    <TimerProvider>
      <TimerButton activeBookId="book" />
    </TimerProvider>,
  );
  fireEvent.focus(window);
  expect(api.get).toHaveBeenCalledOnce();
  await screen.findByRole('button', { name: translate('Start reading timer') });
  fireEvent.focus(window);
  await screen.findByText('01:05');
  fireEvent.focus(window);
  expect(api.get).toHaveBeenCalledTimes(2);
  fireEvent(window, new Event('paper-progress-changed'));
  await act(async () => {});
  expect(api.get).toHaveBeenCalledTimes(3);
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 30_000);
  fireEvent.focus(window);
  fireEvent.focus(window);
  await act(async () => {});
  expect(api.get).toHaveBeenCalledTimes(4);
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

it('saves visible time, stops when idle and resumes on input without a manual start', async () => {
  vi.useFakeTimers();
  let hidden = false;
  vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
  api.get.mockResolvedValue({ data: null });
  api.post.mockResolvedValue({ status: 204 });
  const activity: { current: ReaderActivityState } = { current: {} };
  const view = render(
    <TimerProvider>
      <TimerButton activeBookId="book" beforeFinish={vi.fn()} />
      <ReaderActivity activeBookId="book" fileVersion="pdf" readingNumber={2} activity={activity} />
    </TimerProvider>,
  );
  await act(async () => {});
  expect(screen.queryByRole('button')).toBeNull();
  const times = () => api.post.mock.calls.map(([, , options]) => options.params.seconds);
  expect(times()).toEqual([0]);
  await vi.advanceTimersByTimeAsync(35000);
  hidden = true;
  fireEvent(document, new Event('visibilitychange'));
  fireEvent(window, new Event('pagehide'));
  await vi.advanceTimersByTimeAsync(120000);
  expect(times()).toEqual([0, 30, 35]);
  expect(api.post).toHaveBeenLastCalledWith(
    '/api/reader/timer/activity/book',
    null,
    expect.objectContaining({
      params: {
        fileVersion: 'pdf',
        readingNumber: 2,
        sessionId: api.post.mock.calls[0][2].params.sessionId,
        seconds: 35,
      },
      fetchOptions: { keepalive: true },
    }),
  );
  hidden = false;
  fireEvent(document, new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(360000);
  expect(times().at(-1)).toBe(300);
  activity.current.input?.();
  await vi.advanceTimersByTimeAsync(9000);
  fireEvent(window, new Event('pagehide'));
  activity.current.input?.();
  await vi.advanceTimersByTimeAsync(1000);
  expect(times().slice(-2)).toEqual([0, 9]);
  fireEvent(window, new Event('pageshow'));
  await vi.advanceTimersByTimeAsync(4000);
  view.unmount();
  expect(times().slice(-2)).toEqual([0, 4]);
  expect(api.post.mock.calls.at(-1)?.[2].params.sessionId).not.toBe(
    api.post.mock.calls[0][2].params.sessionId,
  );
});

it('keeps an existing digital timer and sends no page when the reader has saved its position', async () => {
  const digital = { ...session, paperPageCount: null };
  const flush = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  api.get.mockResolvedValue({ data: digital });
  api.post.mockResolvedValue({ data: digital });
  vi.spyOn(message, 'warning');
  render(
    <TimerProvider>
      <TimerButton activeBookId="book" beforeFinish={flush} />
      <ReaderActivity
        activeBookId="book"
        fileVersion="epub"
        readingNumber={1}
        activity={{ current: {} }}
      />
    </TimerProvider>,
  );
  fireEvent.click(await screen.findByText('01:05'));
  const finish = await screen.findByText(translate('Finish session'));
  expect(screen.queryByLabelText(translate('Current page'))).toBeNull();
  fireEvent.click(finish);
  await waitFor(() => expect(message.warning).toHaveBeenCalledOnce());
  expect(api.post).not.toHaveBeenCalled();
  fireEvent.click(finish);
  await waitFor(() =>
    expect(api.post).toHaveBeenCalledWith('/api/reader/timer/session/finish', null, {
      params: { version: 1 },
    }),
  );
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
