import { lazy, Suspense, useState, useEffect } from 'react';
import { activeBooksStatisticApi, type ActiveBooksStatistic } from 'api/activeBooksStatistics';
import { Button, Collapse, Spin } from 'antd';
import { translate } from 'app/language';

const StatisticsContent = lazy(() => import('./StatisticsContent'));

type Props = { userId: string; isOwner?: boolean };

function Details(props: Props) {
  const [statistic, setStatistic] = useState<ActiveBooksStatistic>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setFailed(false);
    activeBooksStatisticApi.getActiveBooksStatistic(props.userId).then(
      ({ data }) => {
        if (active) setStatistic(data);
      },
      () => {
        if (active) setFailed(true);
      },
    );

    return () => {
      active = false;
    };
  }, [props.userId, attempt]);

  if (failed)
    return (
      <div role="alert">
        {translate('Could not load statistics.')}{' '}
        <Button onClick={() => setAttempt((n) => n + 1)}>{translate('Try again')}</Button>
      </div>
    );

  return statistic ? <StatisticsContent {...props} statistic={statistic} /> : <Spin />;
}

export default function DetailedStatistics(props: Props) {
  return (
    <Collapse
      items={[
        {
          key: 'statistics',
          label: translate('Detailed statistics'),
          children: (
            <Suspense fallback={<Spin />}>
              <Details key={props.userId} {...props} />
            </Suspense>
          ),
        },
      ]}
    />
  );
}
