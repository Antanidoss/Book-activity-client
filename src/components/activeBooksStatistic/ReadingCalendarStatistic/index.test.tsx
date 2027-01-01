// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';

const getDay = vi.hoisted(() => vi.fn());
vi.mock('api', () => ({ activeBooksStatisticApi: { getActiveBooksStatisticByDay: getDay } }));
import ReadingCalendarStatistic from './index';

afterEach(() => {
  cleanup();
  getDay.mockReset();
});

it('shows one day tooltip on keyboard focus or hover and hides it for the day dialog', async () => {
  getDay.mockResolvedValue({ data: { result: [] } });
  render(
    <ReadingCalendarStatistic
      userId="reader"
      statistic={{
        today: '2026-12-26',
        readingProgressCalendar: [{ date: '11-12-2026', progress: 132.5 }],
      }}
    />,
  );
  const active = screen.getByLabelText('11.12.2026: 132.5 процентных пунктов');
  const empty = screen.getByLabelText('12.12.2026: 0 процентных пунктов');
  expect(screen.queryByRole('tooltip')).toBeNull();
  act(() => active.focus());
  expect((await screen.findByRole('tooltip')).textContent).toContain('11.12.2026: 132.5');
  fireEvent.mouseOver(empty);
  expect(screen.getByRole('tooltip').textContent).toContain('12.12.2026: 0');
  fireEvent.mouseOut(empty);
  expect(screen.getByRole('tooltip').textContent).toContain('11.12.2026: 132.5');
  expect(document.activeElement).toBe(active);
  fireEvent.keyDown(active, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).toBeNull();
  act(() => empty.focus());
  expect(screen.getByRole('tooltip').textContent).toContain('12.12.2026: 0');
  act(() => empty.blur());
  expect(screen.queryByRole('tooltip')).toBeNull();
  fireEvent.mouseOver(active);
  expect(screen.getByRole('tooltip').textContent).toContain('11.12.2026: 132.5');
  fireEvent.click(active);
  expect(await screen.findByRole('dialog', { name: /Чтение за день/ })).toBeTruthy();
  expect(getDay).toHaveBeenCalledWith('12.11.2026', 'reader', expect.any(AbortSignal));
  fireEvent.mouseOver(empty);
  expect(screen.queryByRole('tooltip')).toBeNull();
});

it('opens today in UTC and switches days, months and years inside the calendar', async () => {
  getDay.mockResolvedValue({ data: { result: [] } });
  render(
    <ReadingCalendarStatistic
      userId="reader"
      statistic={{
        today: '2024-03-30T21:15:00-03:00',
        readingProgressCalendar: [{ date: '29-02-2024', progress: 5 }],
      }}
    />,
  );
  expect(getDay).not.toHaveBeenCalled();
  expect(screen.queryByText('Посмотреть карточку')).toBeNull();
  expect(screen.queryByText('Мой месяц в книгах')).toBeNull();
  fireEvent.click(screen.getByText('Календарь'));
  const calendar = within(await screen.findByRole('dialog', { name: 'Календарь чтения' }));
  const button = (name: string) => calendar.getByRole('button', { name });
  expect(getDay).toHaveBeenLastCalledWith('03.31.2024', 'reader', expect.any(AbortSignal));
  expect(button('Следующий месяц').hasAttribute('disabled')).toBe(true);
  fireEvent.click(button('Предыдущий месяц'));
  expect(getDay).toHaveBeenLastCalledWith('02.29.2024', 'reader', expect.any(AbortSignal));
  expect(
    calendar.getByRole('button', { name: /29 февраля 2024.*чтении/i, pressed: true }),
  ).toBeTruthy();
  fireEvent.click(calendar.getByText('28'));
  expect(getDay).toHaveBeenLastCalledWith('02.28.2024', 'reader', expect.any(AbortSignal));
  expect(await calendar.findByText('За этот день нет записей о чтении')).toBeTruthy();
  fireEvent.click(button('Предыдущий месяц'));
  fireEvent.click(button('Предыдущий месяц'));
  expect(getDay).toHaveBeenLastCalledWith('12.28.2023', 'reader', expect.any(AbortSignal));
  fireEvent.click(button('Сегодня'));
  expect(getDay).toHaveBeenLastCalledWith('03.31.2024', 'reader', expect.any(AbortSignal));
});

it('opens December of a past selected year and prevents choosing future dates', async () => {
  getDay.mockResolvedValue({ data: { result: [] } });
  render(<ReadingCalendarStatistic statistic={{ today: '2026-01-03' }} />);
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Год' }));
  fireEvent.click(await screen.findByTitle('2025'));
  fireEvent.click(screen.getByText('Календарь'));
  const calendar = within(await screen.findByRole('dialog', { name: 'Календарь чтения' }));
  expect(getDay).toHaveBeenLastCalledWith('12.31.2025', undefined, expect.any(AbortSignal));
  fireEvent.click(calendar.getByRole('button', { name: 'Следующий месяц' }));
  expect(getDay).toHaveBeenLastCalledWith('01.03.2026', undefined, expect.any(AbortSignal));
  expect(calendar.getByRole('button', { name: /^4 января 2026/ }).hasAttribute('disabled')).toBe(
    true,
  );
});

it('explains when the selected year has no activity', () => {
  const { unmount } = render(
    <ReadingCalendarStatistic
      statistic={{
        readingProgressCalendar: [],
      }}
    />,
  );
  expect(screen.getByText('За выбранный год активности чтения пока нет')).toBeTruthy();
  unmount();
});

it('shows the selected calendar year including its last day', async () => {
  const current = new Date().getUTCFullYear();
  const year = current - 1;
  const { container } = render(
    <ReadingCalendarStatistic
      statistic={{
        readingProgressCalendar: [{ date: `31-12-${year}`, progress: 4 }],
      }}
    />,
  );
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Год' }));
  fireEvent.click(await screen.findByTitle(String(year)));
  expect(container.querySelector(`[data-date="31-12-${year}"]`)).toBeTruthy();
  const rows = Array.from(container.querySelectorAll('#calendarStatistics-table tbody tr'));
  expect(rows).toHaveLength(7);
  expect(new Set(rows.map((row) => row.children.length)).size).toBe(1);
  expect(container.querySelectorAll('.calendarReading-day')).toHaveLength(
    (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000,
  );
  expect(container.querySelector('.calendarReading-empty button')).toBeNull();
  expect(screen.getByText(`за ${year} год`).textContent).toBe(`4,0 п. п. за ${year} год`);
});

it('labels weekdays and shows progressively stronger colors with a legend', () => {
  const year = new Date().getUTCFullYear();
  const values = [0, 0.5, 2, 4, 6];
  const { container } = render(
    <ReadingCalendarStatistic
      statistic={{
        readingProgressCalendar: values.map((progress, index) => ({
          date: `0${index + 1}-01-${year}`,
          progress,
        })),
      }}
    />,
  );
  expect(
    Array.from(container.querySelectorAll('tbody th')).map((header) => header.textContent),
  ).toEqual(['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']);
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
