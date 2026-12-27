// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import DetailedStatistics from './DetailedStatistics';

const getStatistics = vi.hoisted(() => vi.fn());
vi.mock('api/activeBooksStatistics', () => ({
  activeBooksStatisticApi: { getActiveBooksStatistic: getStatistics },
}));
afterEach(() => {
  cleanup();
  getStatistics.mockReset();
});

vi.mock('./BookStatistics', () => ({
  default: ({ book }: any) => <div>{book.readingPercentage.toFixed(1)}</div>,
}));
const charts = vi.hoisted(() => ({ loaded: false }));
vi.mock('recharts', () => {
  charts.loaded = true;

  return {
    ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
    BarChart: ({ children }: any) => <div>{children}</div>,
    Bar: () => null,
    XAxis: () => null,
    YAxis: () => null,
    Tooltip: () => null,
    CartesianGrid: () => null,
  };
});

describe('detailed statistics', () => {
  it('reveals averages and the selected book totals', async () => {
    getStatistics.mockResolvedValue({
      data: {
        averageProgressPerDay: 2,
        books: [
          {
            bookId: '1',
            bookTitle: 'Book',
            activeBookId: 'a',
            readingPercentage: 25,
            dailyProgress: [],
            progress: 25,
            activeDays: 2,
          },
          {
            bookId: '2',
            bookTitle: 'Different',
            activeBookId: 'b',
            readingPercentage: 10,
            dailyProgress: [],
            progress: 10,
            activeDays: 1,
          },
        ],
      },
    });
    render(<DetailedStatistics userId="user" />);
    expect(getStatistics).not.toHaveBeenCalled();
    const toggle = screen.getByRole('button', { name: /Подробная статистика/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(charts.loaded).toBe(false);
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const select = await screen.findByRole('combobox', {
      name: 'Выберите книгу, чтобы посмотреть её статистику',
    });
    expect(charts.loaded).toBe(true);
    expect(getStatistics).toHaveBeenCalledTimes(1);
    expect(getStatistics).toHaveBeenCalledWith('user');
    expect(screen.getByText(/Прогресс измеряется в процентных пунктах/)).toBeTruthy();
    fireEvent.mouseDown(select);
    fireEvent.change(select, { target: { value: 'oo' } });
    expect(screen.queryByTitle('Different')).toBeNull();
    fireEvent.click(await screen.findByTitle('Book'));
    expect(screen.getByText(/25.0/)).toBeTruthy();
    fireEvent.mouseDown(screen.getByLabelText('close-circle'));
    expect(screen.queryByText(/25.0/)).toBeNull();
  });
});

it('retries details without reloading the calendar', async () => {
  getStatistics.mockRejectedValueOnce(new Error()).mockResolvedValueOnce({ data: { books: [] } });
  render(<DetailedStatistics userId="user" />);
  fireEvent.click(screen.getByRole('button', { name: /Подробная статистика/ }));
  fireEvent.click((await screen.findByRole('alert')).querySelector('button')!);
  await screen.findByText(/Прогресс измеряется/);
  expect(screen.getByText('Пока нет активных или прочитанных книг.')).toBeTruthy();
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(getStatistics).toHaveBeenCalledTimes(2);
});
