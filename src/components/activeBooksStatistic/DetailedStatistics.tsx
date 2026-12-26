import { lazy, Suspense, type ComponentProps } from 'react';
import { Collapse, Spin } from 'antd';
import { translate } from 'app/language';

const StatisticsContent = lazy(() => import('./StatisticsContent'));

export default function DetailedStatistics(props: ComponentProps<typeof StatisticsContent>) {
  return (
    <Collapse
      items={[
        {
          key: 'statistics',
          label: translate('Detailed statistics'),
          children: (
            <Suspense fallback={<Spin />}>
              <StatisticsContent {...props} />
            </Suspense>
          ),
        },
      ]}
    />
  );
}
