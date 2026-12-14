// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('api', () => ({ activeBooksStatisticApi: { getActiveBooksStatisticByDay: mocks.get } }));
vi.mock('commonComponents', () => ({
  CustomDrawer: ({ children, open }: any) => (open ? <div>{children}</div> : null),
  CustomSpin: () => <div>Loading</div>,
}));
vi.mock('antd', () => ({
  Col: ({ children }: any) => <div>{children}</div>,
  Divider: ({ children }: any) => <div>{children}</div>,
}));
import StatisticsPerDay from './index';

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});
const result = (title: string) => ({
  data: { result: [{ bookId: title, bookTitle: title, progress: 10 }] },
});
const view = (day: string, show = true, userId = 'user') => (
  <MemoryRouter>
    <StatisticsPerDay day={day} show={show} userId={userId} onClose={() => {}} />
  </MemoryRouter>
);

it('shows the selected date when the browser cannot parse dotted date strings', async () => {
  const nativeDate = Date;
  vi.stubGlobal(
    'Date',
    new Proxy(nativeDate, {
      construct(target, args) {
        if (typeof args[0] === 'string' && /^\d{2}\.\d{2}\.\d{4}$/.test(args[0])) {
          return new nativeDate(NaN);
        }

        return Reflect.construct(target, args);
      },
    }),
  );
  mocks.get.mockResolvedValueOnce(result('Book'));
  render(view('12.01.2026'));
  await screen.findByText('Book');
  expect(screen.getByText('вт, 1 дек. 2026 г.')).toBeTruthy();
  expect(mocks.get).toHaveBeenCalledWith('12.01.2026', 'user');
});

it('loads a different day after closing the previous day', async () => {
  mocks.get.mockResolvedValueOnce(result('Monday')).mockResolvedValueOnce(result('Tuesday'));
  const { rerender } = render(view('11.30.2026'));
  await screen.findByText('Monday');
  rerender(view('11.30.2026', false));
  rerender(view('12.01.2026'));
  expect(await screen.findByText('Tuesday')).toBeTruthy();
  expect(screen.queryByText('Monday')).toBeNull();
});

it('ignores a late response for the previous day', async () => {
  let resolve!: (value: object) => void;
  mocks.get
    .mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    )
    .mockResolvedValueOnce(result('Tuesday'));
  const { rerender } = render(view('11.30.2026'));
  rerender(view('12.01.2026'));
  await screen.findByText('Tuesday');
  await act(async () => resolve(result('Monday')));
  expect(screen.queryByText('Monday')).toBeNull();
  expect(screen.getByText('Tuesday')).toBeTruthy();
});

it('clears an error when retrying and reloads for another user', async () => {
  mocks.get
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(result('Recovered'))
    .mockResolvedValueOnce(result('Other reader'));
  const { rerender } = render(view('12.01.2026'));
  await screen.findByText(/Не удалось загрузить/);
  rerender(view('12.01.2026', false));
  rerender(view('12.01.2026'));
  await screen.findByText('Recovered');
  rerender(view('12.01.2026', true, 'other'));
  expect(await screen.findByText('Other reader')).toBeTruthy();
});

it('shows percentage progress and hides zero progress', async () => {
  mocks.get.mockResolvedValueOnce({
    data: {
      result: [
        { bookId: 'new', bookTitle: 'New progress', progress: 12.5 },
        { bookId: 'old', bookTitle: 'Old pages', progress: 0 },
      ],
    },
  });
  render(view('12.01.2026'));
  expect(await screen.findByText('New progress')).toBeTruthy();
  expect(screen.getByText(/12\.5% этой книги/)).toBeTruthy();
  expect(screen.queryByText('Old pages')).toBeNull();
});
