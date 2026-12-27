import { notificationLink, translate, translateNotification } from 'app/language';
import React, { useEffect, useRef, useState } from 'react';
import {
  Avatar,
  Badge,
  Button,
  Empty,
  List,
  Popover,
  Pagination,
  Spin,
  Typography,
  notification,
} from 'antd';
import { BellOutlined, CloseOutlined, UserOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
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
      notification.open({
        message: translate('New activity'),
        icon: (
          <Avatar
            src={
              data.FromUserAvatarDataBase64
                ? 'data:image/png;base64,' + data.FromUserAvatarDataBase64
                : undefined
            }
            icon={<UserOutlined />}
          />
        ),
        description: notificationLink(data.MessageNotification) ? (
          <a href={notificationLink(data.MessageNotification)!} style={{ whiteSpace: 'pre-wrap' }}>
            {translateNotification(data.MessageNotification)}
          </a>
        ) : (
          translateNotification(data.MessageNotification)
        ),
      });
    });

    return () => {
      active = false;
      disconnect();
    };
  }, [authenticated]);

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
    <Spin />
  ) : error ? (
    <div>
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
      <List
        itemLayout="horizontal"
        dataSource={notifications}
        style={{ width: 360, maxWidth: '100%', maxHeight: 420, overflowY: 'auto' }}
        renderItem={(item) => (
          <List.Item
            actions={[
              <Button
                key="close"
                aria-label={translate('Remove notification')}
                disabled={removing.includes(item.id)}
                type="text"
                size="small"
                icon={<CloseOutlined />}
                onClick={() => removeNotification(item.id)}
              />,
            ]}
          >
            <List.Item.Meta
              avatar={
                item.fromUser ? (
                  <Link to={`/profile?userId=${item.fromUser.id}`} onClick={() => setOpen(false)}>
                    <Avatar
                      crossOrigin="use-credentials"
                      src={
                        item.fromUser.avatarUrl
                          ? `${SERVER_ADDRESS?.replace(/\/$/, '') ?? ''}${item.fromUser.avatarUrl}`
                          : undefined
                      }
                      icon={<UserOutlined />}
                    />
                  </Link>
                ) : (
                  <Avatar icon={<UserOutlined />} />
                )
              }
              title={<Typography.Text strong>{translate('Reader update')}</Typography.Text>}
              description={
                notificationLink(item.description) ? (
                  <Link
                    to={notificationLink(item.description)!}
                    style={{ whiteSpace: 'pre-wrap' }}
                    onClick={() => setOpen(false)}
                  >
                    {translateNotification(item.description)}
                  </Link>
                ) : (
                  <span style={{ whiteSpace: 'pre-wrap' }}>
                    {translateNotification(item.description)}
                  </span>
                )
              }
            />
          </List.Item>
        )}
      />
    </>
  ) : (
    <div style={{ width: 320, maxWidth: '100%', padding: 12 }}>
      <Empty description={translate('No notifications yet')} />
    </div>
  );

  return (
    <Popover
      destroyOnHidden
      open={open}
      onOpenChange={(next) => {
        if (next && authenticated) setLoading(true);
        setOpen(next);
      }}
      trigger="click"
      placement="bottomRight"
      content={content}
      styles={{ root: { maxWidth: 'calc(100vw - 16px)' }, body: { padding: 8 } }}
    >
      <Badge count={totalCount} size="small">
        <Button
          autoFocus={initialOpen}
          shape="round"
          size="large"
          type="text"
          aria-label={translate('Updates')}
          icon={<BellOutlined />}
        />
      </Badge>
    </Popover>
  );
};

export default Notifications;
