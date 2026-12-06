import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from '@apollo/client';
import { Avatar, Button, Empty, Modal, Pagination, Space } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { ROUT_PAGE_NAME } from 'common';
import { GET_FOLLOW_USERS } from 'query';
import { translate, useLanguage } from 'app/language';
import { SubUnsubButton } from 'commonComponents';

export default function FollowUsers({
  userId,
  list,
  onClose,
  currentUserId,
  changeSubscription,
}: {
  userId: string;
  list: 'followers' | 'following';
  onClose: () => void;
  currentUserId?: string;
  changeSubscription: (userId: string, isSubscribed: boolean) => Promise<boolean>;
}) {
  useLanguage();
  const [page, setPage] = useState(1);
  const pageList = useRef({ userId, list });
  const { data, loading, error, refetch, updateQuery } = useQuery<{
    followUsers: {
      items: {
        id: string;
        userName: string;
        avatarDataBase64: string | null;
        isSubscribed: boolean;
      }[];
      totalCount: number;
    };
  }>(GET_FOLLOW_USERS, {
    variables: { userId, followers: list === 'followers', skip: (page - 1) * 20, take: 20 },
    fetchPolicy: 'network-only',
  });
  const lastPage = Math.max(1, Math.ceil((data?.followUsers.totalCount ?? 0) / 20));
  useEffect(() => {
    if (pageList.current.userId !== userId || pageList.current.list !== list) {
      pageList.current = { userId, list };
      setPage(1);

      return;
    }

    if (!loading && !error && data && page > lastPage) setPage(lastPage);
  }, [data, error, lastPage, list, loading, page, userId]);

  const changeFollow = async (id: string, isSubscribed: boolean) => {
    const success = await changeSubscription(id, isSubscribed);
    if (success && !isSubscribed && list === 'following' && userId === currentUserId) {
      if (page > 1 && data && data.followUsers.totalCount <= (page - 1) * 20 + 1) {
        setPage(page - 1);
      } else {
        void refetch().catch(() => {});
      }
    } else if (success)
      updateQuery((previous) => ({
        ...previous,
        followUsers: {
          ...previous.followUsers,
          items: previous.followUsers.items.map((user) =>
            user.id === id ? { ...user, isSubscribed } : user,
          ),
        },
      }));

    return success;
  };

  return (
    <Modal
      open
      title={translate(list === 'followers' ? 'Followers' : 'Following')}
      onCancel={onClose}
      footer={null}
    >
      {loading || (!error && data && page > lastPage) ? (
        <p>{translate('Loading readers...')}</p>
      ) : error || !data ? (
        <p>
          {translate('Could not load readers.')}{' '}
          <Button onClick={() => refetch()}>{translate('Try again')}</Button>
        </p>
      ) : (
        <>
          {data.followUsers.items.length ? (
            <Space direction="vertical" size="middle" style={{ width: '100%' }}>
              {data.followUsers.items.map((user) => (
                <div key={user.id} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Link
                    to={`${ROUT_PAGE_NAME.USER_PROFILE}?userId=${user.id}`}
                    onClick={onClose}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      flex: 1,
                      minWidth: 0,
                      overflowWrap: 'anywhere',
                    }}
                  >
                    <Avatar
                      src={
                        user.avatarDataBase64
                          ? `data:image/png;base64,${user.avatarDataBase64}`
                          : undefined
                      }
                      icon={<UserOutlined />}
                      style={{ flexShrink: 0 }}
                    />
                    <span>{user.userName}</span>
                  </Link>
                  {user.id !== currentUserId && (
                    <SubUnsubButton
                      userId={user.id}
                      isSubscription={user.isSubscribed}
                      style={{ flexShrink: 0 }}
                      subscribeToUser={(id) => changeFollow(id, true)}
                      unsubscribeUser={(id) => changeFollow(id, false)}
                    />
                  )}
                </div>
              ))}
            </Space>
          ) : (
            <Empty description={translate('No readers found')} />
          )}
          {data.followUsers.totalCount > 0 && (
            <Pagination
              hideOnSinglePage
              current={page}
              pageSize={20}
              total={data.followUsers.totalCount}
              onChange={setPage}
              showSizeChanger={false}
            />
          )}
        </>
      )}
    </Modal>
  );
}
