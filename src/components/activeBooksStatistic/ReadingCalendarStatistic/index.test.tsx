// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { it, expect, vi } from 'vitest';
vi.mock('./StatisticsPerDay', () => ({ default: () => null }));
import ReadingCalendarStatistic from './index';
it('shows the selected calendar year including its last day', async () => {
  const current = new Date().getUTCFullYear();
  const year = current - 1;
  const { container } = render(<ReadingCalendarStatistic statistic={{ averagePagesReadPerDay: 0, averagePagesReadPerWeek: 0, averagePagesReadPerMouth: 0, numberPagesReadPerYear: 0, readingProgressCalendar: [{ date: `31-12-${year}`, progress: 4 }] }} />);
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Year' }));
  fireEvent.click(await screen.findByTitle(String(year)));
  expect(container.querySelector(`[data-date="31-12-${year}"]`)).toBeTruthy();
  const rows = Array.from(container.querySelectorAll('#calendarStatistics-table tbody tr'));
  expect(rows).toHaveLength(7);
  expect(new Set(rows.map(row => row.children.length)).size).toBe(1);
  expect(container.querySelectorAll('.calendarReading-day')).toHaveLength((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000);
  expect(container.querySelector('.calendarReading-empty button')).toBeNull();
  expect(screen.getByText(/4.0 percentage points in the selected year/)).toBeTruthy();
});
