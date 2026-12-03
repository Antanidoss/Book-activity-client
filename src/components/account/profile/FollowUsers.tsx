import React, { useState } from 'react';
import { useQuery } from '@apollo/client';
import { Avatar, Button, Empty, Modal, Pagination, Space } from 'antd';
import { UserOutlined } from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { ROUT_PAGE_NAME } from 'common';
import { GET_FOLLOW_USERS } from 'query';
import { translate, useLanguage } from 'app/language';

export default function FollowUsers({ userId, list, onClose }: {
  userId: string;
  list: 'followers' | 'following';
  onClose: () => void;
}) {
  useLanguage();
  const [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useQuery<{
    followUsers: { items: { id: string; userName: string; avatarDataBase64: string | null }[]; totalCount: number };
  }>(GET_FOLLOW_USERS, {
    variables: { userId, followers: list === 'followers', skip: (page - 1) * 20, take: 20 },
    fetchPolicy: 'network-only',
  });

  return (
    <Modal open title={translate(list === 'followers' ? 'Followers' : 'Following')} onCancel={onClose} footer={null}>
      {loading ? <p>{translate('Loading readers...')}</p> : error || !data ? (
        <p>{translate('Could not load readers.')} <Button onClick={() => refetch()}>{translate('Try again')}</Button></p>
      ) : (
        <>
          {data.followUsers.items.length ? (
          <Space direction="vertical" size="middle">
            {data.followUsers.items.map((user) => (
              <Link key={user.id} to={`${ROUT_PAGE_NAME.USER_PROFILE}?userId=${user.id}`} onClick={onClose}>
                <Space>
                  <Avatar src={user.avatarDataBase64 ? `data:image/png;base64,${user.avatarDataBase64}` : undefined} icon={<UserOutlined />} />
                  {user.userName}
                </Space>
              </Link>
            ))}
          </Space>
          ) : <Empty description={translate('No readers found')} />}
          {data.followUsers.totalCount > 0 && <Pagination hideOnSinglePage current={page} pageSize={20} total={data.followUsers.totalCount} onChange={setPage} showSizeChanger={false} />}
        </>
      )}
    </Modal>
  );
}
