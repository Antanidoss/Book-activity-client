import { translate } from 'app/language';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Select, Tooltip } from 'antd';
import date from 'date-and-time';
import './styles.css';
import { ActiveBooksStatistic } from 'api';
import StatisticsPerDay from './StatisticsPerDay';
import MonthCalendar, { weekdays } from './MonthCalendar';
import ShareReadingMonth from './ShareReadingMonth';

const dayLabel = new Intl.DateTimeFormat('ru-RU', { timeZone: 'UTC' });
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// Keep a complete week at both ends for Tab and Shift+Tab, even with partial weeks.
const edgeWeeks = 2;
const overscan = 2;
const colors = [
  'var(--level-0)',
  'var(--level-1)',
  'var(--level-2)',
  'var(--level-3)',
  'var(--level-4)',
];

function CalendarDays({ children, disabled }: { children: React.ReactNode; disabled: boolean }) {
  const [hovered, setHovered] = useState<HTMLButtonElement>();
  const [focused, setFocused] = useState<HTMLButtonElement>();
  const active = hovered ?? focused;

  useLayoutEffect(() => {
    if (hovered && !hovered.isConnected) setHovered(undefined);
  }, [hovered, children]);

  function dismiss() {
    setHovered(undefined);
    setFocused(undefined);
  }

  return (
    <tbody
      onMouseOver={({ target }) => {
        if (!disabled && target instanceof HTMLButtonElement) setHovered(target);
      }}
      onMouseOut={() => setHovered(undefined)}
      onFocus={({ target }) => {
        if (!disabled && target instanceof HTMLButtonElement) {
          setHovered(undefined);
          setFocused(target);
        }
      }}
      onBlur={() => setFocused(undefined)}
      onKeyDown={({ key }) => {
        if (key === 'Escape') dismiss();
      }}
      onClick={dismiss}
    >
      {children}
      {active &&
        createPortal(
          <Tooltip
            open
            trigger={[]}
            title={active.getAttribute('aria-label')}
            styles={{ root: { pointerEvents: 'none' } }}
          >
            <span aria-hidden style={{ display: 'block', height: '100%', pointerEvents: 'none' }} />
          </Tooltip>,
          active,
        )}
    </tbody>
  );
}

type DayProps = { progress: Map<string, number>; setDay: (day: string) => void };

const CalendarDay = React.memo(function CalendarDay({
  time,
  progress,
  setDay,
}: DayProps & { time: number }) {
  const value = new Date(time);
  const key = date.format(value, 'DD-MM-YYYY', true);
  const amount = progress.get(key);
  const label = `${dayLabel.format(value)}: ${amount?.toFixed(1) ?? '0'} ${translate('percentage points')}`;

  return (
    <td
      className="calendarReading-day"
      data-date={key}
      style={{
        backgroundColor:
          colors[
            amount && amount > 0 ? (amount <= 1 ? 1 : amount <= 3 ? 2 : amount <= 5 ? 3 : 4) : 0
          ],
      }}
    >
      <button
        className="calendarReading-button"
        type="button"
        aria-label={label}
        onClick={() => setDay(date.format(value, 'MM.DD.YYYY', true))}
      />
    </td>
  );
});

function YearCalendar({
  year,
  initialMonth,
  progress,
  setDay,
  disabled,
}: DayProps & { year: number; initialMonth: number; disabled: boolean }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const monthLabelRef = useRef<HTMLTableCellElement>(null);
  const start = Date.UTC(year, 0, 1);
  const offset = (new Date(start).getUTCDay() + 6) % 7;
  const days = (Date.UTC(year + 1, 0, 1) - start) / 86400000;
  const weeks = Math.ceil((offset + days) / 7);
  const lastEdge = weeks - edgeWeeks;
  const monthWeeks = months.map((_, month) =>
    Math.floor((offset + (Date.UTC(year, month, 1) - start) / 86400000) / 7),
  );

  const [{ first, end }, setRange] = useState({ first: edgeWeeks, end: edgeWeeks });
  const [focusedRow, setFocusedRow] = useState(-1);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;

    let automaticScrollLeft: number;
    const alignToMonth = () => {
      const monthLabel = monthLabelRef.current;
      if (!monthLabel || initialMonth === 0) {
        scroller.scrollLeft = 0;
      } else {
        const stickyColumnWidth = scroller.querySelector('th')?.getBoundingClientRect().width ?? 0;
        scroller.scrollLeft = Math.floor(
          scroller.scrollLeft +
            monthLabel.getBoundingClientRect().left -
            scroller.getBoundingClientRect().left -
            stickyColumnWidth,
        );
      }

      automaticScrollLeft = scroller.scrollLeft;
    };

    alignToMonth();
    if (typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(alignToMonth);
    const controller = new AbortController();
    const options = { signal: controller.signal, passive: true };
    const stop = () => {
      observer.disconnect();
      controller.abort();
    };

    // A wide layout can clamp scrollLeft even if the width changes back within one frame.
    scroller.addEventListener(
      'scroll',
      () => {
        if (scroller.scrollLeft !== automaticScrollLeft) alignToMonth();
      },
      options,
    );
    scroller.addEventListener(
      'wheel',
      (event) => {
        if (event.deltaX || event.shiftKey) stop();
      },
      options,
    );
    scroller.addEventListener(
      'pointerdown',
      (event) => {
        if (event.target === scroller) stop();
      },
      options,
    );
    let touchX = 0;
    scroller.addEventListener(
      'touchstart',
      (event) => {
        touchX = event.touches[0].clientX;
      },
      options,
    );
    scroller.addEventListener(
      'touchmove',
      (event) => {
        if (Math.abs(event.touches[0].clientX - touchX) > 5) stop();
      },
      options,
    );
    scroller.addEventListener(
      'focusin',
      (event) => {
        if (event.target instanceof Element && event.target.matches(':focus-visible')) stop();
      },
      options,
    );

    observer.observe(scroller);
    const table = scroller.querySelector('table');
    if (table) observer.observe(table);

    return stop;
  }, [initialMonth]);

  // Keep loading visible weeks after manual scrolling stops automatic alignment.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const table = scroller.querySelector('table');
    const cells = table?.tHead?.rows[0].cells;
    if (!table || !cells || typeof ResizeObserver === 'undefined') {
      setRange({ first: edgeWeeks, end: lastEdge });

      return;
    }

    const updateWeeks = () => {
      const left = cells[1].getBoundingClientRect().left;
      const step = cells[2].getBoundingClientRect().left - left;
      const x = Math.max(
        0,
        Math.min(scroller.getBoundingClientRect().left - left, lastEdge * step),
      );
      const first = step ? Math.max(edgeWeeks, Math.floor(x / step) - overscan) : edgeWeeks;
      const end = step
        ? Math.min(lastEdge, Math.ceil((x + scroller.clientWidth) / step) + overscan)
        : lastEdge;
      setRange((previous) =>
        previous.first === first && previous.end === end ? previous : { first, end },
      );
    };

    updateWeeks();

    const observer = new ResizeObserver(updateWeeks);
    observer.observe(scroller);
    observer.observe(table);
    scroller.addEventListener('scroll', updateWeeks);

    return () => {
      observer.disconnect();
      scroller.removeEventListener('scroll', updateWeeks);
    };
  }, [lastEdge]);

  return (
    <div ref={scrollerRef} style={{ overflowX: 'auto' }}>
      <table id="calendarStatistics-table">
        <thead>
          <tr>
            <td />
            {Array.from({ length: weeks }, (_, week) => {
              const month = monthWeeks.indexOf(week);

              return (
                <td key={week} ref={month === initialMonth ? monthLabelRef : undefined}>
                  {month >= 0 ? translate(months[month]) : ''}
                </td>
              );
            })}
          </tr>
        </thead>
        <CalendarDays disabled={disabled}>
          {Array.from({ length: 7 }, (_, weekday) => (
            <tr
              key={weekday}
              style={{ height: 10 }}
              onFocus={() => setFocusedRow(weekday)}
              onBlur={({ currentTarget, relatedTarget }) => {
                // The day dialog restores focus to its trigger after closing.
                if (!disabled && !currentTarget.contains(relatedTarget)) setFocusedRow(-1);
              }}
            >
              <th scope="row">{translate(weekdays[weekday])}</th>
              {Array.from({ length: weeks }, (_, week) => {
                const index = week * 7 + weekday - offset;
                if (index < 0 || index >= days)
                  return <td key={week} className="calendarReading-empty" aria-hidden="true" />;

                if (focusedRow !== weekday && week >= edgeWeeks && week < lastEdge) {
                  if (week < first)
                    return week === edgeWeeks ? (
                      <td key="before" colSpan={first - edgeWeeks} aria-hidden />
                    ) : null;
                  if (week >= end)
                    return week === end ? (
                      <td key="after" colSpan={lastEdge - end} aria-hidden />
                    ) : null;
                }

                return (
                  <CalendarDay
                    key={week}
                    time={start + index * 86400000}
                    progress={progress}
                    setDay={setDay}
                  />
                );
              })}
            </tr>
          ))}
        </CalendarDays>
      </table>
    </div>
  );
}

const ReadingCalendarStatistic: React.FC<{
  statistic: ActiveBooksStatistic;
  userId?: string;
  isOwner?: boolean;
}> = ({ statistic, userId, isOwner }) => {
  const now = statistic.today ? new Date(statistic.today) : new Date();
  const currentYear = now.getUTCFullYear();
  const [year, setYear] = useState(currentYear);
  const [day, setDay] = useState('');
  const firstYear = Math.min(
    currentYear - 9,
    ...(statistic.readingProgressCalendar ?? [])
      .map((item) => Number(item.date.slice(-4)))
      .filter((value) => Number.isInteger(value) && value > 0 && value <= currentYear),
  );
  const years = Array.from({ length: currentYear - firstYear + 1 }, (_, i) => currentYear - i);
  const progress = new Map(
    (statistic.readingProgressCalendar ?? []).map((item) => [item.date, item.progress]),
  );
  const total = (statistic.readingProgressCalendar ?? [])
    .filter((item) => item.date.endsWith(`-${year}`))
    .reduce((sum, item) => sum + item.progress, 0);

  return (
    <>
      <div className="calendarReading">
        <div className="calendarReading-controls">
          <label htmlFor="calendar-year">{translate('Year')}</label>
          <Select
            id="calendar-year"
            aria-label={translate('Year')}
            value={year}
            onChange={setYear}
            options={years.map((value) => ({ value, label: String(value) }))}
          />
          <MonthCalendar
            key={`${year}:${userId}`}
            year={year}
            today={now}
            firstYear={firstYear}
            progress={progress}
            userId={userId}
          />
          {isOwner && (
            <ShareReadingMonth
              key={`${userId}:${year}`}
              year={year}
              today={now}
              firstYear={firstYear}
            />
          )}
        </div>
        <div className="calendarReading-total">
          {total === 0 ? (
            translate('No reading activity in the selected year yet')
          ) : (
            <>
              <strong>
                {total.toLocaleString('ru-RU', {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}{' '}
                {translate('pp')}
              </strong>{' '}
              {translate('for the year').replace('{year}', String(year))}
            </>
          )}
        </div>
        <YearCalendar
          key={year}
          year={year}
          initialMonth={year === currentYear ? now.getUTCMonth() : 0}
          progress={progress}
          setDay={setDay}
          disabled={!!day}
        />
        <div
          className="calendarReading-legend"
          aria-label={translate('Daily progress in percentage points')}
        >
          <span>{translate('Daily progress in percentage points')}:</span>
          {['0', '>0–1', '>1–3', '>3–5', '>5'].map((range, index) => (
            <span key={range}>
              <span
                className="calendarReading-swatch"
                style={{ backgroundColor: colors[index] }}
                aria-hidden="true"
              />
              {range}
            </span>
          ))}
        </div>
      </div>
      <StatisticsPerDay day={day} show={!!day} userId={userId} onClose={() => setDay('')} />
    </>
  );
};

export default ReadingCalendarStatistic;
