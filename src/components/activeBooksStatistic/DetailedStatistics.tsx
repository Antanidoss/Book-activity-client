import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ActiveBooksStatistic } from 'api';
import { Collapse, Select } from 'antd';
import { translate, useLanguage } from 'app/language';
import BookStatistics from './BookStatistics';
import styles from './statistics.module.css';

export default function DetailedStatistics({
  statistic,
  userId,
  isOwner,
}: {
  statistic: ActiveBooksStatistic;
  userId?: string;
  isOwner?: boolean;
}) {
  const { language } = useLanguage();
  const [bookId, setBookId] = useState('');
  const books = statistic.books ?? [];
  const book = books.find((item) => item.bookId === bookId);
  const months = useMemo(() => {
    const now = new Date();
    const result = Array.from({ length: 12 }, (_, i) => {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + i, 1));

      return {
        key: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`,
        progress: 0,
      };
    });
    for (const item of statistic.readingProgressCalendar ?? []) {
      const [, month, year] = item.date.split('-');
      const entry = result.find((value) => value.key === `${year}-${month}`);
      if (entry) entry.progress += item.progress;
    }

    return result.map((item) => ({
      ...item,
      month: new Date(
        Date.UTC(Number(item.key.slice(0, 4)), Number(item.key.slice(5)) - 1, 1),
      ).toLocaleString(language === 'ru' ? 'ru-RU' : 'en-US', { month: 'long', timeZone: 'UTC' }),
      progress: Math.round(item.progress * 10) / 10,
    }));
  }, [statistic.readingProgressCalendar, language]);

  return (
    <Collapse
      items={[
        {
          key: 'statistics',
          label: translate('Detailed statistics'),
          children: (
            <div className={styles.statisticsContent}>
              <section className={styles.section}>
                <h3 className={styles.sectionTitle}>{translate('Progress by month')}</h3>
                <p className={styles.description}>
                  {translate('Percentage points over the last 12 calendar months (UTC).')}
                </p>
                <p className={styles.description}>
                  {translate(
                    'Progress is measured in percentage points: each update adds the increase in the percentage of a book read. Progress across books is added together, so totals can exceed 100.',
                  )}
                </p>
                <div className={styles.chart} aria-hidden="true">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={months}>
                      <CartesianGrid vertical={false} stroke="var(--border)" />
                      <XAxis
                        stroke="var(--muted)"
                        dataKey="month"
                        tickLine={false}
                        axisLine={false}
                        fontSize={11}
                      />
                      <YAxis
                        stroke="var(--muted)"
                        tickLine={false}
                        axisLine={false}
                        fontSize={11}
                        width={35}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--surface)',
                          borderColor: 'var(--border)',
                        }}
                        cursor={{ fill: 'var(--tint)' }}
                      />
                      <Bar
                        dataKey="progress"
                        fill="#5a8ef5"
                        radius={[5, 5, 0, 0]}
                        maxBarSize={40}
                        name={translate('Progress')}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <Collapse
                  ghost
                  items={[
                    {
                      key: 'data',
                      label: translate('Show chart data'),
                      children: (
                        <table className={styles.dataTable}>
                          <caption>{translate('Progress by month')}</caption>
                          <tbody>
                            {months.map((month) => (
                              <tr key={month.key}>
                                <th scope="row">{month.month}</th>
                                <td>{month.progress.toFixed(1)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ),
                    },
                  ]}
                />
              </section>
              <section className={styles.section}>
                <h3 className={styles.sectionTitle}>{translate('Total stats')}</h3>
                <p className={styles.description}>
                  {translate(
                    'Averages include only days, weeks and months with recorded progress.',
                  )}
                </p>
                <div className={styles.metrics}>
                  {[
                    [
                      translate('Average progress per active day:'),
                      statistic.averageProgressPerDay,
                    ],
                    [
                      translate('Average progress per active week:'),
                      statistic.averageProgressPerWeek,
                    ],
                    [
                      translate('Average progress per active month:'),
                      statistic.averageProgressPerMonth,
                    ],
                  ].map(([label, value]) => (
                    <div className={styles.metric} key={String(label)}>
                      <div className={styles.metricLabel}>{label}</div>
                      <div className={styles.metricValue}>{Number(value ?? 0).toFixed(1)}</div>
                      <div className={styles.metricUnit}>{translate('percentage points')}</div>
                    </div>
                  ))}
                </div>
              </section>
              <section className={styles.bookSection}>
                <label htmlFor="statistics-book" className={styles.sectionTitle}>
                  {translate('Select a book to view its statistics')}
                </label>
                <Select
                  className={styles.bookSelect}
                  id="statistics-book"
                  aria-label={translate('Select a book to view its statistics')}
                  value={bookId || undefined}
                  placeholder={translate('Select a book to view its statistics')}
                  showSearch
                  allowClear
                  optionFilterProp="label"
                  onChange={(value) => setBookId(value ?? '')}
                  options={books.map((item) => ({ value: item.bookId, label: item.bookTitle }))}
                />
                {book && userId && (
                  <BookStatistics
                    key={book.bookId}
                    book={book}
                    userId={userId}
                    isOwner={!!isOwner}
                  />
                )}
                {!books.length && <p>{translate('No active or completed books yet.')}</p>}
              </section>
            </div>
          ),
        },
      ]}
    />
  );
}
