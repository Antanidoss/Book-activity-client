// @vitest-environment jsdom
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import DetailedStatistics from './DetailedStatistics';
vi.mock('recharts', () => ({ ResponsiveContainer: ({ children }: any) => <div>{children}</div>, BarChart: ({ children }: any) => <div>{children}</div>, Bar: () => null, XAxis: () => null, YAxis: () => null, Tooltip: () => null, CartesianGrid: () => null }));

describe('detailed statistics', () => {
  it('reveals averages and the selected book totals', () => {
    render(<DetailedStatistics statistic={{ averageProgressPerDay: 2, averagePagesReadPerDay: 0, averagePagesReadPerWeek: 0, averagePagesReadPerMouth: 0, numberPagesReadPerYear: 0, books: [{ bookId: '1', bookTitle: 'Book', progress: 25, countPagesRead: 10, activeDays: 2 }] }} />);
    expect(screen.getByText('Detailed statistics').parentElement?.hasAttribute('open')).toBe(false);
    fireEvent.click(screen.getByText('Detailed statistics'));
    expect(screen.getByText('Book')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Choose a book'), { target: { value: '1' } });
    expect(screen.getByText(/25.0/)).toBeTruthy();
  });
});

