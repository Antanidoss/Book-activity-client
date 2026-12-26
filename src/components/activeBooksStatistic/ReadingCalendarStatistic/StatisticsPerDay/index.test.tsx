// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { MockedProvider } from '@apollo/client/testing';
import { GET_BOOK_COVERS } from 'query/books';

const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('api', () => ({ activeBooksStatisticApi: { getActiveBooksStatisticByDay: mocks.get } }));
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
    <MockedProvider
      mocks={[
        {
          request: { query: GET_BOOK_COVERS },
          variableMatcher: () => true,
          maxUsageCount: Infinity,
          result: { data: { books: { items: [] } } },
        },
      ]}
    >
      <StatisticsPerDay day={day} show={show} userId={userId} onClose={() => {}} />
    </MockedProvider>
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
  expect(screen.getByRole('dialog', { name: /Чтение за день/ })).toBeTruthy();
  expect(screen.getByText(/вторник, 1 декабря 2026/i)).toBeTruthy();
  expect(mocks.get).toHaveBeenCalledWith('12.01.2026', 'user', expect.any(AbortSignal));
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
  expect(mocks.get.mock.calls[0][2]).toMatchObject({ aborted: true });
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
  fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));
  await screen.findByText('Recovered');
  expect(screen.queryByText(/Не удалось загрузить/)).toBeNull();
  rerender(view('12.01.2026', true, 'other'));
  expect(await screen.findByText('Other reader')).toBeTruthy();
});

it('shows daily book gains and sums percentage points across books without a 100% cap', async () => {
  mocks.get.mockResolvedValueOnce({
    data: {
      result: [
        { bookId: 'new', bookTitle: 'Мессия Дюны', progress: 48.9 },
        { bookId: 'other', bookTitle: 'Солярис', progress: 83.6 },
        { bookId: 'old', bookTitle: 'Old pages', progress: 0 },
      ],
    },
  });
  render(view('12.01.2026'));
  const link = await screen.findByRole('link', { name: /Мессия Дюны/ });
  expect(link.getAttribute('href')).toBe('/book?bookId=new');
  expect(link.textContent).toContain('48,9%');
  expect(screen.getByText('83,6%')).toBeTruthy();
  expect(screen.getByText(/132,5 п\. п\./)).toBeTruthy();
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
  expect(screen.queryByText('Old pages')).toBeNull();
});

it('shows a neutral empty state for days without recorded progress', async () => {
  mocks.get.mockResolvedValueOnce({ data: { result: [{ progress: 0 }, {}] } });
  render(view('12.01.2026'));
  expect(await screen.findByText('За этот день нет записей о чтении')).toBeTruthy();
  expect(screen.queryByRole('list')).toBeNull();
});

it('keeps small gains for missing books without a broken link', async () => {
  mocks.get.mockResolvedValueOnce({ data: { result: [{ progress: 0.01 }] } });
  render(view('12.01.2026'));
  expect(await screen.findByText('Книга недоступна')).toBeTruthy();
  expect(screen.getByText('<0,1%')).toBeTruthy();
  expect(screen.queryByRole('link')).toBeNull();
});
