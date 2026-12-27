import { BellOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { translate } from 'app/language';
import { lazy, Suspense, useState } from 'react';

const Notifications = lazy(() => import('components/notifications'));

export function NotificationButton({ authenticated }: { authenticated: boolean }) {
  const [opened, setOpened] = useState(false);
  const button = (
    <Button
      shape="round"
      size="large"
      type="text"
      aria-label={translate('Updates')}
      icon={<BellOutlined />}
      onClick={() => setOpened(true)}
    />
  );
  if (!authenticated && !opened) return button;

  return (
    <Suspense fallback={authenticated ? null : button}>
      <Notifications initialOpen={!authenticated} />
    </Suspense>
  );
}
