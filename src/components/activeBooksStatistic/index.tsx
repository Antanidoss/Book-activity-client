import { translate, useLanguage } from 'app/language';
import React, { useEffect, useState } from 'react';
import { Button, Divider } from 'antd';
import ReadingCalendarStatistic from './ReadingCalendarStatistic';
import { activeBooksStatisticApi, ActiveBooksStatistic as ActiveBooksStatisticModel } from 'api';
import { CustomSpin } from 'commonComponents';

const ActiveBooksStatistic: React.FC = () => {
  useLanguage();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [statistic, setStatistic] = useState<ActiveBooksStatisticModel>();

  useEffect(() => {
    setLoading(true);
    setError(false);
    activeBooksStatisticApi
      .getActiveBooksStatistic()
      .then((result) => {
        setStatistic(result.data);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
        setError(true);
      });
  }, [attempt]);

  if (loading) return <CustomSpin loading={loading} />;
  if (error || !statistic)
    return (
      <div>
        {translate('Could not load statistics.')}{' '}
        <Button onClick={() => setAttempt(attempt + 1)}>{translate('Try again')}</Button>
      </div>
    );

  return (
    <>
      <Divider style={{ marginTop: '50px' }} orientation="center">
        {translate('Calendar statistics')}
      </Divider>
      <ReadingCalendarStatistic statistic={statistic as ActiveBooksStatisticModel} />

      <Divider style={{ marginTop: '100px' }} orientation="center">
        {translate('Total stats')}
      </Divider>
      <div style={{ textAlign: 'center', marginTop: '50px' }}>
        <p>
          {translate(
            'Averages include only days, weeks and months with recorded progress. The calendar shows the last 52 weeks (UTC).',
          )}
        </p>
        <h3>
          {translate('Average progress per active day:')}{' '}
          {(statistic.averageProgressPerDay ?? 0).toFixed(1)} {translate('percentage points')}
        </h3>
        <h3>
          {translate('Average progress per active week:')}{' '}
          {(statistic.averageProgressPerWeek ?? 0).toFixed(1)} {translate('percentage points')}
        </h3>
        <h3>
          {translate('Average progress per active month:')}{' '}
          {(statistic.averageProgressPerMonth ?? 0).toFixed(1)} {translate('percentage points')}
        </h3>
      </div>
    </>
  );
};

export default ActiveBooksStatistic;
