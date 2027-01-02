import { translate } from 'app/language';
import React, { useEffect, useRef, useState } from 'react';
import { Badge, Button, Empty, Popover, Pagination, Spin, notification } from 'antd';
import { BellOutlined, DeleteOutlined } from '@ant-design/icons';
import { notificationApi, isBadStatusCode, SERVER_ADDRESS } from 'api';
import {
  GetNotifications,
  GetNotificationsItem,
  GET_NOTIFICATIONS,
  GET_NOTIFICATION_COUNT,
} from 'query';
import { useLazyQuery } from '@apollo/client';
import { commonSelectors, userSelectors, useAppSelector } from 'store';
import { SignalRNotification, signalRUtil } from 'common';
import { NotificationContent } from './NotificationContent';
import styles from './notifications.module.css';

const Notifications: React.FC<{ initialOpen?: boolean }> = ({ initialOpen = false }) => {
  const currentUserId = useAppSelector(userSelectors.userId);
  const appInitialized = useAppSelector(commonSelectors.initialized);
  const isAuthenticated = useAppSelector(userSelectors.isAuthenticated);
  const recipient = appInitialized && isAuthenticated ? currentUserId : undefined;

  return <NotificationBell key={recipient} authenticated={!!recipient} initialOpen={initialOpen} />;
};

const NotificationBell: React.FC<{ authenticated: boolean; initialOpen: boolean }> = ({
  authenticated,
  initialOpen,
}) => {
  const [alerts, holder] = notification.useNotification({ maxCount: 4, duration: 3 });
  const [open, setOpen] = useState(initialOpen);
  const [notifications, setNotifications] = useState<GetNotificationsItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const loadedAttempt = useRef(-1);
  const [removing, setRemoving] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const [getCount] = useLazyQuery<GetNotifications>(GET_NOTIFICATION_COUNT, {
    fetchPolicy: 'no-cache',
  });
  const [getNotifications] = useLazyQuery<GetNotifications>(GET_NOTIFICATIONS, {
    fetchPolicy: 'no-cache',
  });

  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    const disconnect = signalRUtil.connectToUserNotificationHub((data: SignalRNotification) => {
      if (!active) return;
      setAttempt((value) => value + 1);
      alerts.open({
        key: data.NotificationId,
        message: (
          <div className={styles.alert}>
            <NotificationContent
              description={data.MessageNotification}
              senderId={data.FromUserId}
              src={
                data.FromUserAvatarDataBase64
                  ? 'data:image/png;base64,' + data.FromUserAvatarDataBase64
                  : undefined
              }
              onOpen={() => alerts.destroy(data.NotificationId)}
            />
          </div>
        ),
      });
    });

    return () => {
      active = false;
      disconnect();
    };
  }, [authenticated, alerts]);

  useEffect(() => {
    if (!authenticated) return;
    if (!open && loadedAttempt.current === attempt) return;
    let active = true;
    setLoading(open);
    setError(false);
    // A live event must not reuse a snapshot requested before that event.
    const context = { queryDeduplication: false };
    const request = open
      ? getNotifications({ variables: { skip: (page - 1) * 20, take: 20 }, context })
      : getCount({ context });
    request
      .then((res) => {
        if (!active) return;
        if (res.error) throw res.error;
        loadedAttempt.current = attempt;
        const total = res.data?.notifications.totalCount ?? 0;
        setTotalCount(total);
        if (!open) return;
        const lastPage = Math.max(1, Math.ceil(total / 20));
        if (page > lastPage) {
          setPage(lastPage);

          return;
        }

        setNotifications(res.data?.notifications.items ?? []);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setError(true);
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [authenticated, getCount, getNotifications, page, attempt, open]);

  const removeNotification = (notificationId: string) => {
    if (removing.includes(notificationId)) return;
    setRemoving((ids) => [...ids, notificationId]);
    notificationApi
      .removeNotification(notificationId)
      .then((res) => {
        if (!isBadStatusCode(res.status)) setAttempt((value) => value + 1);
      })
      .catch(() => {
        /* The API interceptor reports the failure. */
      })
      .finally(() => setRemoving((ids) => ids.filter((id) => id !== notificationId)));
  };

  const content = loading ? (
    <div className={styles.status}>
      <Spin />
    </div>
  ) : error ? (
    <div className={styles.status}>
      {translate('Could not load notifications.')}{' '}
      <Button onClick={() => setAttempt((value) => value + 1)}>{translate('Try again')}</Button>
    </div>
  ) : notifications.length ? (
    <>
      <Pagination
        hideOnSinglePage
        current={page}
        pageSize={20}
        total={totalCount}
        onChange={setPage}
        showSizeChanger={false}
        size="small"
      />
      <ul className={styles.list}>
        {notifications.map(({ id, description, fromUser }) => (
          <li key={id} className={styles.row}>
            <NotificationContent
              description={description}
              senderId={fromUser?.id}
              src={
                fromUser?.avatarUrl
                  ? (SERVER_ADDRESS?.replace(/\/$/, '') ?? '') + fromUser.avatarUrl
                  : undefined
              }
              onOpen={() => setOpen(false)}
            />
            <Button
              aria-label={translate('Remove notification')}
              disabled={removing.includes(id)}
              type="text"
              shape="circle"
              size="large"
              className={styles.remove}
              icon={<DeleteOutlined />}
              onClick={() => removeNotification(id)}
            />
          </li>
        ))}
      </ul>
    </>
  ) : (
    <div className={styles.status}>
      <Empty description={translate('No notifications yet')} />
    </div>
  );

  return (
    <>
      {holder}
      <Popover
        destroyOnHidden
        open={open}
        onOpenChange={(next) => {
          if (next && authenticated) setLoading(true);
          setOpen(next);
        }}
        trigger="click"
        placement="bottomRight"
        arrow={false}
        align={{ offset: [11, 14] }}
        content={
          <div className={styles.panel}>
            <h2>{translate('Updates')}</h2>
            {content}
          </div>
        }
        styles={{ root: { maxWidth: 'calc(100vw - 16px)' }, body: { padding: 0 } }}
      >
        <Badge count={totalCount} size="small">
          <Button
            autoFocus={initialOpen}
            shape="round"
            size="large"
            type="text"
            aria-expanded={open}
            aria-label={translate('Updates')}
            icon={<BellOutlined />}
          />
        </Badge>
      </Popover>
    </>
  );
};

export default Notifications;
