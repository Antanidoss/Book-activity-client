import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ActiveBooksStatistic } from 'api';
import { translate, useLanguage } from 'app/language';

export default function DetailedStatistics({ statistic }: { statistic: ActiveBooksStatistic }) {
  useLanguage();
  const [bookId, setBookId] = useState('');
  const books = statistic.books ?? [];
  const book = books.find(item => item.bookId === bookId);
  const months = useMemo(() => {
    const now = new Date();
    const result = Array.from({ length: 12 }, (_, i) => {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1));
      return { key: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`, progress: 0 };
    });
    for (const item of statistic.readingProgressCalendar ?? []) {
      const [, month, year] = item.date.split('-');
      const entry = result.find(value => value.key === `${year}-${month}`);
      if (entry) entry.progress += item.progress;
    }
    return result.map(item => ({ ...item, progress: Math.round(item.progress * 10) / 10 }));
  }, [statistic.readingProgressCalendar]);

  return <details>
    <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{translate('Detailed statistics')}</summary>
    <div style={{ paddingTop: 20 }}>
      <h3>{translate('Progress by month')}</h3>
      <p>{translate('Percentage points over the last 12 calendar months (UTC).')}</p>
      <div style={{ width: '100%', height: 240 }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%"><BarChart data={months}>
          <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="key" /><YAxis /><Tooltip /><Bar dataKey="progress" fill="#4096ff" name={translate('Progress')} />
        </BarChart></ResponsiveContainer>
      </div>
      <details><summary>{translate('Show chart data')}</summary><table><caption>{translate('Progress by month')}</caption><tbody>{months.map(month => <tr key={month.key}><th scope="row">{month.key}</th><td>{month.progress.toFixed(1)}</td></tr>)}</tbody></table></details>
      <h3>{translate('Total stats')}</h3>
      <p>{translate('Averages include only days, weeks and months with recorded progress. The calendar shows the last 52 weeks (UTC).')}</p>
      <p>{translate('Average progress per active day:')} {(statistic.averageProgressPerDay ?? 0).toFixed(1)} {translate('percentage points')}</p>
      <p>{translate('Average progress per active week:')} {(statistic.averageProgressPerWeek ?? 0).toFixed(1)} {translate('percentage points')}</p>
      <p>{translate('Average progress per active month:')} {(statistic.averageProgressPerMonth ?? 0).toFixed(1)} {translate('percentage points')}</p>
      <label htmlFor="statistics-book">{translate('Choose a book')}</label>{' '}
      <select id="statistics-book" value={bookId} onChange={event => setBookId(event.target.value)}>
        <option value="">{translate('Choose a book')}</option>
        {books.map(item => <option key={item.bookId} value={item.bookId}>{item.bookTitle}</option>)}
      </select>
      {book && <div><p>{translate('Recorded progress:')} {book.progress.toFixed(1)} {translate('percentage points')}</p><p>{translate('Recorded pages:')} {book.countPagesRead}</p><p>{translate('Active days:')} {book.activeDays}</p></div>}
      {!books.length && <p>{translate('No active or completed books yet.')}</p>}
    </div>
  </details>;
}
