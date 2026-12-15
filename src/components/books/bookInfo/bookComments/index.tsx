import { translate } from 'app/language';
import React, { useEffect, useState } from 'react';
import { Avatar, Button, List, Pagination, Rate, Space, Typography } from 'antd';
import { useLoginRedirect } from 'app/useLoginRedirect';
import { Link } from 'react-router-dom';
import {
  LikeTwoTone,
  DislikeTwoTone,
  LikeOutlined,
  DislikeOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useLazyQuery } from '@apollo/client';
import { GetBookOpinions, GetBookOpinionsItem, GET_BOOK_OPINIONS } from 'query';
import { userSelectors, useAppSelector } from 'store';
import { bookOpinionApi, isBadStatusCode } from 'api';
import { CustomSpin } from 'commonComponents';
import { ROUT_PAGE_NAME } from 'common';
import ReviewActions from 'components/bookOpinion/ReviewActions';
import styles from './index.module.css';

const { Title } = Typography;

const BookComments: React.FC<{ bookId: string; onChanged?: () => void; revision?: number }> = ({
  bookId,
  onChanged,
  revision,
}) => {
  const currentUserId = useAppSelector(userSelectors.userId);
  const redirectToLogin = useLoginRedirect();

  const isAuthenticated = useAppSelector(userSelectors.isAuthenticated);

  const [bookOpinions, setBookOpinions] = useState<GetBookOpinionsItem[]>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [pending, setPending] = useState<string[]>([]);

  const [getBookOpinions] = useLazyQuery<GetBookOpinions>(GET_BOOK_OPINIONS, {
    fetchPolicy: 'network-only',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    getBookOpinions({
      variables: {
        bookId: bookId,
        skip: (page - 1) * 8,
        take: 8,
      },
    })
      .then((res) => {
        if (!active) return;
        if (res.error) throw res.error;
        const lastPage = Math.max(1, Math.ceil((res.data?.bookOpinions.totalCount ?? 0) / 8));
        if (page > lastPage) {
          setPage(lastPage);

          return;
        }

        setBookOpinions(res.data?.bookOpinions.items);
        setTotalCount(res.data?.bookOpinions.totalCount ?? 0);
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
  }, [getBookOpinions, bookId, attempt, page, revision]);

  const changeReaction = async (
    review: GetBookOpinionsItem,
    reaction: 'like' | 'dislike',
    remove: boolean,
  ) => {
    if (!isAuthenticated) {
      redirectToLogin();

      return;
    }

    const userId = review.user.id;
    if (pending.includes(userId)) return;
    setPending((previous) => [...previous, userId]);
    try {
      const request =
        reaction === 'like'
          ? remove
            ? bookOpinionApi.removeLike
            : bookOpinionApi.addLike
          : remove
            ? bookOpinionApi.removeDislike
            : bookOpinionApi.addDislike;
      const res = await request(bookId, userId, review.id);
      if (isBadStatusCode(res.status)) return;
      setBookOpinions((previous) =>
        previous?.map((opinion) => {
          if (opinion.id !== review.id) return opinion;
          const hasLike = reaction === 'like' ? !remove : remove && opinion.hasLike;
          const hasDislike = reaction === 'dislike' ? !remove : remove && opinion.hasDislike;

          return {
            ...opinion,
            hasLike,
            hasDislike,
            likesCount: opinion.likesCount + Number(hasLike) - Number(opinion.hasLike),
            dislikesCount: opinion.dislikesCount + Number(hasDislike) - Number(opinion.hasDislike),
          };
        }),
      );
    } catch {
      // The API interceptor reports failures; retain the previous reaction for retry.
    } finally {
      setPending((previous) => previous.filter((id) => id !== userId));
    }
  };

  if (loading) return <CustomSpin loading={loading} />;
  if (error)
    return (
      <div>
        {translate('Could not load reviews.')}{' '}
        <Button onClick={() => setAttempt((n) => n + 1)}>{translate('Try again')}</Button>
      </div>
    );

  if (!bookOpinions?.length)
    return (
      <div>
        <Title level={4}>{translate('Comments')}</Title>
        {translate('No reviews yet.')}
      </div>
    );

  const data = bookOpinions.map((o) => ({
    key: o.user.id,
    title: (
      <div className={styles.reviewHeader}>
        <Link to={`${ROUT_PAGE_NAME.USER_PROFILE}?userId=${o.user.id}`}>{o.user.userName}</Link>
        {currentUserId && currentUserId === o.user.id && (
          <ReviewActions
            review={o}
            onChanged={onChanged ?? (() => setAttempt((value) => value + 1))}
          />
        )}
      </div>
    ),
    avatar: (
      <Link to={`${ROUT_PAGE_NAME.USER_PROFILE}?userId=${o.user.id}`}>
        <Avatar
          size={40}
          src={
            o.user.avatarDataBase64 ? `data:image/png;base64,${o.user.avatarDataBase64}` : undefined
          }
          icon={<UserOutlined />}
        />
      </Link>
    ),
    description: o.description,
    grade: <Rate value={o.grade} disabled allowHalf />,
    likes: o.hasLike ? (
      <Button
        disabled={pending.includes(o.user.id)}
        onClick={() => changeReaction(o, 'like', true)}
      >
        <LikeTwoTone /> {o.likesCount}
      </Button>
    ) : (
      <Button
        disabled={pending.includes(o.user.id)}
        onClick={() => changeReaction(o, 'like', false)}
      >
        <LikeOutlined /> {o.likesCount}
      </Button>
    ),
    dislikes: o.hasDislike ? (
      <Button
        disabled={pending.includes(o.user.id)}
        onClick={() => changeReaction(o, 'dislike', true)}
      >
        <DislikeTwoTone /> {o.dislikesCount}
      </Button>
    ) : (
      <Button
        disabled={pending.includes(o.user.id)}
        onClick={() => changeReaction(o, 'dislike', false)}
      >
        <DislikeOutlined /> {o.dislikesCount}
      </Button>
    ),
  }));

  return (
    <div>
      <Title level={4}>{translate('Comments')}</Title>
      <List
        className={styles.reviews}
        itemLayout="vertical"
        dataSource={data}
        renderItem={(opinion) => (
          <List.Item key={opinion.key}>
            <List.Item.Meta
              avatar={opinion.avatar}
              title={opinion.title}
              description={opinion.grade}
            />
            <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              {opinion.description}
            </p>
            <Space style={{ marginTop: 12 }} wrap>
              {opinion.likes}
              {opinion.dislikes}
            </Space>
          </List.Item>
        )}
      />
      <Pagination
        style={{ marginTop: 12 }}
        hideOnSinglePage
        current={page}
        pageSize={8}
        total={totalCount}
        onChange={setPage}
        showSizeChanger={false}
      />
    </div>
  );
};

export default BookComments;
