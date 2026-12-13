import { translate, useLanguage } from 'app/language';
import { Avatar, Button, Empty, Input, Pagination, Typography } from 'antd';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOutlined, CommentOutlined, UserOutlined } from '@ant-design/icons';
import { useLazyQuery } from '@apollo/client';
import { GetUsers, GetUsersItem, GET_USERS } from 'query';
import { userSelectors, useAppSelector } from 'store';
import { userApi, isBadStatusCode } from 'api';
import { CustomSpin, SubUnsubButton } from 'commonComponents';
import { ROUT_PAGE_NAME } from 'common';
import styles from './index.module.css';

const { Paragraph, Title } = Typography;

const AllUser: React.FC = () => {
  useLanguage();
  const [users, setUsers] = useState<GetUsersItem[]>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [name, setName] = useState('');
  const [completedBook, setCompletedBook] = useState('');
  const currentUserId = useAppSelector(userSelectors.userId);

  const [getUsers] = useLazyQuery<GetUsers>(GET_USERS, {
    fetchPolicy: 'network-only',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    getUsers({
      variables: {
        skip: (page - 1) * 20,
        take: 20,
        name,
        completedBook,
        filter: currentUserId ? { id: { neq: currentUserId } } : undefined,
      },
    })
      .then((res) => {
        if (!active) return;
        if (res.error) throw res.error;
        const lastPage = Math.max(1, Math.ceil((res.data?.users.totalCount ?? 0) / 20));
        if (page > lastPage) {
          setPage(lastPage);

          return;
        }

        setUsers(res.data?.users.items);
        setTotalCount(res.data?.users.totalCount ?? 0);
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
  }, [getUsers, attempt, page, currentUserId, name, completedBook]);

  const visibleUsers =
    currentUserId !== undefined ? users?.filter((u) => u.id !== currentUserId) : users;

  const subUnsubUser = (userId: string, isSubscription: boolean) => {
    return (
      isSubscription ? userApi.subscribeToUser(userId) : userApi.unsubscribeUser(userId)
    ).then((res) => {
      const success = !isBadStatusCode(res.status);

      if (success) {
        setUsers((previous) =>
          previous?.map((u) => {
            if (u.id === userId) {
              return { ...u, isSubscribed: isSubscription };
            }

            return u;
          }),
        );
      }

      return success;
    });
  };

  return (
    <div className={styles.page}>
      <div className={`page-card ${styles.hero}`}>
        <Title level={2} style={{ marginTop: 0, marginBottom: 8 }}>
          {translate('Meet other readers')}
        </Title>
        <Paragraph style={{ marginBottom: 0 }}>
          {translate(
            'Browse the community, jump into profiles, and follow readers whose activity you want to keep up with.',
          )}
        </Paragraph>
      </div>

      <div className={styles.filters}>
        <Input.Search
          aria-label={translate('Search readers by name or nickname')}
          placeholder={translate('Search readers by name or nickname')}
          allowClear
          enterButton={translate('Search')}
          onSearch={(value) => {
            setPage(1);
            setName(value);
          }}
        />
        <Input.Search
          aria-label={translate('Search by completed book')}
          placeholder={translate('Search by completed book')}
          allowClear
          enterButton={translate('Search')}
          onSearch={(value) => {
            setPage(1);
            setCompletedBook(value);
          }}
        />
      </div>

      {loading ? (
        <CustomSpin loading />
      ) : error ? (
        <div>
          {translate('Could not load readers.')}{' '}
          <Button onClick={() => setAttempt((n) => n + 1)}>{translate('Try again')}</Button>
        </div>
      ) : visibleUsers?.length ? (
        <div className={styles.list}>
          {visibleUsers.map((user) => (
            <div className={styles.card} key={user.id}>
              <div className={styles.meta}>
                <Link to={`${ROUT_PAGE_NAME.USER_PROFILE}?userId=${user.id}`}>
                  <Avatar
                    className={styles.avatar}
                    size={96}
                    shape="square"
                    src={
                      user.avatarDataBase64
                        ? `data:image/png;base64,${user.avatarDataBase64}`
                        : undefined
                    }
                    icon={<UserOutlined />}
                    alt={user.userName}
                  />
                </Link>

                <div>
                  <Link to={`${ROUT_PAGE_NAME.USER_PROFILE}?userId=${user.id}`}>
                    <Title level={4} style={{ margin: 0 }}>
                      {[user.firstName, user.lastName].filter(Boolean).join(' ') || user.userName}
                    </Title>
                    <span>@{user.userName}</span>
                  </Link>
                  <div className={styles.chips}>
                    <span className={styles.chip}>
                      <BookOutlined /> {user.completedBookCount} {translate('books read')}
                    </span>
                    <span className={styles.chip}>
                      <CommentOutlined /> {user.bookOpinionCount} {translate('reviews')}
                    </span>
                  </div>
                </div>
              </div>

              <SubUnsubButton
                userId={user.id}
                unsubscribeUser={(userId) => subUnsubUser(userId, false)}
                subscribeToUser={(userId) => subUnsubUser(userId, true)}
                isSubscription={user.isSubscribed}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="page-card" style={{ padding: 32 }}>
          <Empty description={translate('No readers found')} />
        </div>
      )}
      {!loading && !error && (
        <Pagination
          hideOnSinglePage
          current={page}
          pageSize={20}
          total={totalCount}
          onChange={setPage}
          showSizeChanger={false}
        />
      )}
    </div>
  );
};

export default AllUser;
