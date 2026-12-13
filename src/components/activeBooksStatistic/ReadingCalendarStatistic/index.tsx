import { translate, useLanguage } from 'app/language';
import React, { useState } from 'react';
import { Col, Select, Tooltip } from 'antd';
import date from 'date-and-time';
import './styles.css';
import { ActiveBooksStatistic } from 'api';
import StatisticsPerDay from './StatisticsPerDay';

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const colors = [
  'var(--level-0)',
  'var(--level-1)',
  'var(--level-2)',
  'var(--level-3)',
  'var(--level-4)',
];

const ReadingCalendarStatistic: React.FC<{ statistic: ActiveBooksStatistic; userId?: string }> = ({
  statistic,
  userId,
}) => {
  useLanguage();
  const now = new Date();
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
  const start = new Date(Date.UTC(year, 0, 1));
  const offset = (start.getUTCDay() + 6) % 7;
  const days = (Date.UTC(year + 1, 0, 1) - start.getTime()) / 86400000;
  const weeks = Math.ceil((offset + days) / 7);
  const total = (statistic.readingProgressCalendar ?? [])
    .filter((item) => item.date.endsWith(`-${year}`))
    .reduce((sum, item) => sum + item.progress, 0);
  const months = Array.from({ length: 12 }, (_, month) =>
    translate(
      ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month],
    ),
  );

  return (
    <>
      <Col style={{ textAlign: 'center', overflowX: 'auto' }}>
        <div style={{ width: '100%', maxWidth: '1000px', margin: '0 auto', textAlign: 'left' }}>
          <label htmlFor="calendar-year">{translate('Year')}</label>{' '}
          <Select
            id="calendar-year"
            aria-label={translate('Year')}
            value={year}
            onChange={setYear}
            options={years.map((value) => ({ value, label: String(value) }))}
          />
          <div style={{ padding: '10px 0' }}>
            {total === 0 ? (
              translate('No reading activity in the selected year yet')
            ) : (
              <>
                {total.toFixed(1)} {translate('percentage points in the selected year')}
              </>
            )}
          </div>
          <table id="calendarStatistics-table">
            <thead>
              <tr>
                <td />
                {Array.from({ length: weeks }, (_, week) => {
                  const first = Math.max(0, week * 7 - offset);
                  const last = Math.min(days - 1, week * 7 + 6 - offset);
                  const firstDate = new Date(start.getTime() + first * 86400000);
                  const lastDate = new Date(start.getTime() + last * 86400000);
                  const month =
                    firstDate.getUTCDate() === 1
                      ? firstDate.getUTCMonth()
                      : lastDate.getUTCDate() <= 7
                        ? lastDate.getUTCMonth()
                        : -1;

                  return <td key={week}>{month >= 0 ? months[month] : ''}</td>;
                })}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: 7 }, (_, weekday) => (
                <tr key={weekday} style={{ height: 10 }}>
                  <th scope="row">{translate(weekdays[weekday])}</th>
                  {Array.from({ length: weeks }, (_, week) => {
                    const index = week * 7 + weekday - offset;
                    if (index < 0 || index >= days)
                      return <td key={week} className="calendarReading-empty" aria-hidden="true" />;
                    const value = new Date(start.getTime() + index * 86400000);
                    const localDate = new Date(
                      value.getUTCFullYear(),
                      value.getUTCMonth(),
                      value.getUTCDate(),
                    );
                    const key = date.format(localDate, 'DD-MM-YYYY');
                    const amount = progress.get(key);
                    const label = `${localDate.toLocaleDateString(document.documentElement.lang === 'ru' ? 'ru-RU' : 'en-US')}: ${amount?.toFixed(1) ?? '0'} ${translate('percentage points')}`;

                    return (
                      <Tooltip key={week} title={label}>
                        <td
                          className="calendarReading-day"
                          data-date={key}
                          style={{
                            backgroundColor:
                              colors[
                                amount && amount > 0
                                  ? amount <= 1
                                    ? 1
                                    : amount <= 3
                                      ? 2
                                      : amount <= 5
                                        ? 3
                                        : 4
                                  : 0
                              ],
                          }}
                        >
                          <button
                            className="calendarReading-button"
                            type="button"
                            aria-label={label}
                            onClick={() => setDay(date.format(localDate, 'MM.DD.YYYY'))}
                          />
                        </td>
                      </Tooltip>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div
            className="calendarReading-legend"
            aria-label={translate('Daily progress in percentage points')}
          >
            {translate('Daily progress in percentage points')}:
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
      </Col>
      <StatisticsPerDay day={day} show={!!day} userId={userId} onClose={() => setDay('')} />
    </>
  );
};

export default ReadingCalendarStatistic;
