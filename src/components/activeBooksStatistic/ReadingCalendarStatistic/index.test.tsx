// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { it, expect, vi } from 'vitest';

vi.mock('./StatisticsPerDay', () => ({ default: () => null }));
import ReadingCalendarStatistic from './index';

it('explains when the selected year has no activity', () => {
  const { unmount } = render(
    <ReadingCalendarStatistic
      statistic={{
        averagePagesReadPerDay: 0,
        averagePagesReadPerWeek: 0,
        averagePagesReadPerMouth: 0,
        numberPagesReadPerYear: 0,
        readingProgressCalendar: [],
      }}
    />,
  );
  expect(screen.getByText('No reading activity in the selected year yet')).toBeTruthy();
  unmount();
});

it('shows the selected calendar year including its last day', async () => {
  const current = new Date().getUTCFullYear();
  const year = current - 1;
  const { container } = render(
    <ReadingCalendarStatistic
      statistic={{
        averagePagesReadPerDay: 0,
        averagePagesReadPerWeek: 0,
        averagePagesReadPerMouth: 0,
        numberPagesReadPerYear: 0,
        readingProgressCalendar: [{ date: `31-12-${year}`, progress: 4 }],
      }}
    />,
  );
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Year' }));
  fireEvent.click(await screen.findByTitle(String(year)));
  expect(container.querySelector(`[data-date="31-12-${year}"]`)).toBeTruthy();
  const rows = Array.from(container.querySelectorAll('#calendarStatistics-table tbody tr'));
  expect(rows).toHaveLength(7);
  expect(new Set(rows.map((row) => row.children.length)).size).toBe(1);
  expect(container.querySelectorAll('.calendarReading-day')).toHaveLength(
    (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000,
  );
  expect(container.querySelector('.calendarReading-empty button')).toBeNull();
  expect(screen.getByText(/4.0 percentage points in the selected year/)).toBeTruthy();
});

it('labels weekdays and shows progressively stronger colors with a legend', () => {
  const year = new Date().getUTCFullYear();
  const values = [0, 0.5, 2, 4, 6];
  const { container } = render(
    <ReadingCalendarStatistic
      statistic={{
        averagePagesReadPerDay: 0,
        averagePagesReadPerWeek: 0,
        averagePagesReadPerMouth: 0,
        numberPagesReadPerYear: 0,
        readingProgressCalendar: values.map((progress, index) => ({
          date: `0${index + 1}-01-${year}`,
          progress,
        })),
      }}
    />,
  );
  expect(
    Array.from(container.querySelectorAll('tbody th')).map((header) => header.textContent),
  ).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  const colors = values.map(
    (_, index) =>
      (container.querySelector(`[data-date="0${index + 1}-01-${year}"]`) as HTMLElement).style
        .backgroundColor,
  );
  expect(new Set(colors).size).toBe(5);
  expect(container.querySelector('.calendarReading-legend')?.textContent).toContain(
    '>0–1>1–3>3–5>5',
  );
  expect(
    (container.querySelector(`[data-date="06-01-${year}"]`) as HTMLElement).style.backgroundColor,
  ).toBe(colors[0]);
});
