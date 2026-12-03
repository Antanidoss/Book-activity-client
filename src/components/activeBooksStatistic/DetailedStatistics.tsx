import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ActiveBooksStatistic } from 'api';
import { Collapse, Select } from 'antd';
import { translate, useLanguage } from 'app/language';
import BookStatistics from './BookStatistics';

export default function DetailedStatistics({ statistic, userId, isOwner }: { statistic: ActiveBooksStatistic; userId?: string; isOwner?: boolean }) {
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
    return result.map(item => ({ ...item, month: new Date(Date.UTC(Number(item.key.slice(0, 4)), Number(item.key.slice(5)) - 1, 1)).toLocaleString(document.documentElement.lang === 'ru' ? 'ru-RU' : 'en-US', { month: 'long', timeZone: 'UTC' }), progress: Math.round(item.progress * 10) / 10 }));
  }, [statistic.readingProgressCalendar, document.documentElement.lang]);

  return <Collapse items={[{ key: 'statistics', label: translate('Detailed statistics'), children: <div>
      <h3>{translate('Progress by month')}</h3>
      <p>{translate('Percentage points over the last 12 calendar months (UTC).')}</p>
      <p>{translate('Progress is measured in percentage points: each update adds the increase in the percentage of a book read. Progress across books is added together, so totals can exceed 100.')}</p>
      <div style={{ width: '100%', height: 240 }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%"><BarChart data={months}>
          <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" /><YAxis /><Tooltip /><Bar dataKey="progress" fill="#4096ff" name={translate('Progress')} />
        </BarChart></ResponsiveContainer>
      </div>
      <Collapse items={[{ key: 'data', label: translate('Show chart data'), children: <table><caption>{translate('Progress by month')}</caption><tbody>{months.map(month => <tr key={month.key}><th scope="row">{month.month}</th><td>{month.progress.toFixed(1)}</td></tr>)}</tbody></table> }]} />
      <h3>{translate('Total stats')}</h3>
      <p>{translate('Averages include only days, weeks and months with recorded progress.')}</p>
      <p>{translate('Average progress per active day:')} {(statistic.averageProgressPerDay ?? 0).toFixed(1)} {translate('percentage points')}</p>
      <p>{translate('Average progress per active week:')} {(statistic.averageProgressPerWeek ?? 0).toFixed(1)} {translate('percentage points')}</p>
      <p>{translate('Average progress per active month:')} {(statistic.averageProgressPerMonth ?? 0).toFixed(1)} {translate('percentage points')}</p>
      <label htmlFor="statistics-book">{translate('Select a book to view its statistics')}</label>{' '}
      <Select id="statistics-book" aria-label={translate('Select a book to view its statistics')} value={bookId || undefined}
        placeholder={translate('Select a book to view its statistics')} showSearch allowClear optionFilterProp="label" onChange={value => setBookId(value ?? '')} style={{ minWidth: 200, maxWidth: '100%' }}
        options={books.map(item => ({ value: item.bookId, label: item.bookTitle }))} />
      {book && userId && <BookStatistics key={book.bookId} book={book} userId={userId} isOwner={!!isOwner} />}
      {!books.length && <p>{translate('No active or completed books yet.')}</p>}
    </div> }]} />;
}
