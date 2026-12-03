// @vitest-environment jsdom
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import DetailedStatistics from './DetailedStatistics';
vi.mock('recharts', () => ({ ResponsiveContainer: ({ children }: any) => <div>{children}</div>, BarChart: ({ children }: any) => <div>{children}</div>, Bar: () => null, XAxis: () => null, YAxis: () => null, Tooltip: () => null, CartesianGrid: () => null }));

describe('detailed statistics', () => {
  it('reveals averages and the selected book totals', async () => {
    render(<DetailedStatistics statistic={{ averageProgressPerDay: 2, averagePagesReadPerDay: 0, averagePagesReadPerWeek: 0, averagePagesReadPerMouth: 0, numberPagesReadPerYear: 0, books: [{ bookId: '1', bookTitle: 'Book', progress: 25, countPagesRead: 10, activeDays: 2 }, { bookId: '2', bookTitle: 'Different', progress: 10, countPagesRead: 3, activeDays: 1 }] }} />);
    const toggle = screen.getByRole('button', { name: /Detailed statistics/i });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const select = screen.getByRole('combobox', { name: 'Choose a book' });
    expect(screen.getByText(/Progress is measured in percentage points/)).toBeTruthy();
    fireEvent.mouseDown(select);
    fireEvent.change(select, { target: { value: 'oo' } });
    expect(screen.queryByTitle('Different')).toBeNull();
    fireEvent.click(await screen.findByTitle('Book'));
    expect(screen.getByText(/25.0/)).toBeTruthy();
    fireEvent.mouseDown(screen.getByLabelText('close-circle'));
    expect(screen.queryByText(/25.0/)).toBeNull();
  });
});
