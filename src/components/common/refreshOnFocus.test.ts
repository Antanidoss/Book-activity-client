// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { refreshOnFocus, freshMs } from './refreshOnFocus';

afterEach(() => {
  vi.useRealTimers();
});

it('does one trailing refresh after switching tabs quickly, even without another focus', () => {
  vi.useFakeTimers();
  const refresh = vi.fn();
  const deadline = Date.now() + freshMs;
  const stop = refreshOnFocus(() => deadline, refresh);
  window.dispatchEvent(new Event('blur'));
  window.dispatchEvent(new Event('focus'));
  window.dispatchEvent(new Event('focus'));
  vi.advanceTimersByTime(freshMs - 1);
  expect(refresh).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(refresh).toHaveBeenCalledOnce();
  stop();
});

it('skips redundant revalidation after a mutation refresh or unmount', () => {
  vi.useFakeTimers();
  const refresh = vi.fn();
  let deadline = Date.now() + freshMs;
  const stop = refreshOnFocus(() => deadline, refresh);
  window.dispatchEvent(new Event('blur'));
  window.dispatchEvent(new Event('focus'));
  deadline += freshMs;
  vi.advanceTimersByTime(freshMs);
  expect(refresh).not.toHaveBeenCalled();
  window.dispatchEvent(new Event('blur'));
  window.dispatchEvent(new Event('focus'));
  stop();
  vi.advanceTimersByTime(freshMs);
  expect(refresh).not.toHaveBeenCalled();
});

it('revalidates when an older in-flight response lands after returning', () => {
  vi.useFakeTimers();
  const refresh = vi.fn();
  let deadline = Infinity;
  const stop = refreshOnFocus(() => deadline, refresh);
  window.dispatchEvent(new Event('blur'));
  window.dispatchEvent(new Event('focus'));
  vi.advanceTimersByTime(2000);
  deadline = Date.now() + freshMs;
  vi.advanceTimersByTime(freshMs);
  expect(refresh).toHaveBeenCalledOnce();
  stop();
});
