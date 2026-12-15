import { notificationLink, translate, translateNotification } from 'app/language';
import React, { useEffect, useState } from 'react';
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
import { notificationApi, isBadStatusCode } from 'api';
import { GetNotifications, GetNotificationsItem, GET_NOTIFICATIONS } from 'query';
import { useLazyQuery } from '@apollo/client';
import { commonSelectors, userSelectors, useAppSelector } from 'store';
import { SignalRNotification, signalRUtil } from 'common';

const Notifications: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<GetNotificationsItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [removing, setRemoving] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  const currentUserId = useAppSelector(userSelectors.userId);
  const appInitialized = useAppSelector(commonSelectors.initialized);
  const isAuthenticated = useAppSelector(userSelectors.isAuthenticated);

  const [getNotifications] = useLazyQuery<GetNotifications>(GET_NOTIFICATIONS, {
    fetchPolicy: 'network-only',
  });

  useEffect(() => {
    setNotifications([]);
    setTotalCount(0);
    setPage(1);
    setLoading(false);
    setError(false);
    if (!appInitialized || !isAuthenticated || !currentUserId) return;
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
  }, [appInitialized, currentUserId, isAuthenticated]);

  useEffect(() => {
    if (!appInitialized || !isAuthenticated || !currentUserId) return;
    let active = true;
    setLoading(true);
    setError(false);
    getNotifications({
      variables: { skip: (page - 1) * 20, take: 20 },
      // A live event must not reuse a snapshot requested before that event.
      context: { queryDeduplication: false },
    })
      .then((res) => {
        if (!active) return;
        if (res.error) throw res.error;
        const total = res.data?.notifications.totalCount ?? 0;
        setTotalCount(total);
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
  }, [appInitialized, currentUserId, isAuthenticated, getNotifications, page, attempt]);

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
                      src={
                        item.fromUser.avatarDataBase64
                          ? `data:image/png;base64,${item.fromUser.avatarDataBase64}`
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
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="bottomRight"
      content={content}
      styles={{ root: { maxWidth: 'calc(100vw - 16px)' }, body: { padding: 8 } }}
    >
      <Badge count={totalCount} size="small">
        <Button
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
