import React, { useCallback, useEffect, useState } from 'react';
import { Button, Image, List, Rate, Space, Typography } from 'antd';
import { Link, useNavigate } from 'react-router-dom';
import { LikeTwoTone, DislikeTwoTone, LikeOutlined, DislikeOutlined } from '@ant-design/icons';
import { useLazyQuery } from '@apollo/client';
import { GetBookOpinions, GetBookOpinionsItem, GET_BOOK_OPINIONS } from 'query';
import { userSelectors, useAppSelector } from 'store';
import { bookOpinionApi, isBadStatusCode } from 'api';
import { CustomSpin } from 'commonComponents';
import { ROUT_PAGE_NAME } from 'common';

const { Title } = Typography;

const BookComments: React.FC<{ bookId: string }> = ({ bookId }) => {
  const navigate = useNavigate();

  const isAuthenticated = useAppSelector(userSelectors.isAuthenticated);

  const [bookOpinions, setBookOpinions] = useState<GetBookOpinionsItem[]>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const [getBookOpinions] = useLazyQuery<GetBookOpinions>(GET_BOOK_OPINIONS);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    getBookOpinions({
      variables: {
        bookId: bookId,
        skip: 0,
        take: 8,
      },
    }).then((res) => {
      if (!active) return;
      if (res.error) throw res.error;
      setBookOpinions(res.data?.bookOpinions.items);
      setLoading(false);
    }).catch(() => {
      if (active) { setError(true); setLoading(false); }
    });
    return () => { active = false; };
  }, [getBookOpinions, bookId, attempt]);

  const checkIsAuthenticated = () => {
    if (!isAuthenticated) {
      navigate(ROUT_PAGE_NAME.USER_LOGIN);
    }
  };

  const removeBookOpinionLike = useCallback(
    (userId: string) => {
      bookOpinionApi.removeLike(bookId, userId).then((res) => {
        if (isBadStatusCode(res.status)) return;

        setBookOpinions(
          [...(bookOpinions ?? [])].map((o) => {
            const opinion = { ...o };
            if (opinion.user.id === userId) {
              opinion.likesCount--;
              opinion.hasLike = false;
            }

            return opinion;
          }),
        );
      });
    },
    [bookOpinions, bookId],
  );

  const addBookOpinionLike = useCallback(
    (userId: string, hasDislike: boolean) => {
      checkIsAuthenticated();

      bookOpinionApi.addLike(bookId, userId).then((res) => {
        if (isBadStatusCode(res.status)) return;

        setBookOpinions(
          bookOpinions?.map((o) => {
            const opinion = { ...o };
            if (opinion.user.id === userId) {
              if (hasDislike) {
                opinion.dislikesCount--;
                opinion.hasDislike = false;
              }

              opinion.hasLike = true;
              opinion.likesCount++;
            }

            return opinion;
          }),
        );
      });
    },
    [bookOpinions, bookId, checkIsAuthenticated],
  );

  const removeBookOpinionDislike = useCallback(
    (userId: string) => {
      bookOpinionApi.removeDislike(bookId, userId).then((res) => {
        if (isBadStatusCode(res.status)) return;

        setBookOpinions(
          [...(bookOpinions ?? [])].map((o) => {
            const opinion = { ...o };
            if (opinion.user.id === userId) {
              opinion.dislikesCount--;
              opinion.hasDislike = false;
            }

            return opinion;
          }),
        );
      });
    },
    [bookOpinions, bookId],
  );

  const addBookOpinionDislike = useCallback(
    (userId: string, hasLike: boolean) => {
      checkIsAuthenticated();

      bookOpinionApi.addDislike(bookId, userId).then((res) => {
        if (isBadStatusCode(res.status)) return;

        setBookOpinions(
          [...(bookOpinions ?? [])].map((o) => {
            const opinion = { ...o };
            if (opinion.user.id === userId) {
              if (hasLike) {
                opinion.likesCount--;
                opinion.hasLike = false;
              }

              opinion.hasDislike = true;
              opinion.dislikesCount++;
            }

            return opinion;
          }),
        );
      });
    },
    [bookOpinions, bookId, checkIsAuthenticated],
  );

  if (loading) return <CustomSpin loading={loading} />;
  if (error) return <div>Could not load reviews. <Button onClick={() => setAttempt((n) => n + 1)}>Try again</Button></div>;

  if (!bookOpinions?.length) return null;

  const data = bookOpinions.map((o) => ({
    key: o.user.id,
    title: <Link to={`${ROUT_PAGE_NAME.USER_PROFILE}?userId=${o.user.id}`}>{o.user.userName}</Link>,
    avatar: (
      <Link to={`${ROUT_PAGE_NAME.USER_PROFILE}?userId=${o.user.id}`}>
        <Image
          preview={false}
          style={{ width: '40px', maxHeight: '40px', borderRadius: '10px' }}
          src={'data:image/png;base64,' + o.user.avatarDataBase64}
        />
      </Link>
    ),
    description: o.description,
    grade: <Rate value={o.grade} disabled />,
    likes: o.hasLike ? (
      <Button onClick={() => removeBookOpinionLike(o.user.id)}>
        <LikeTwoTone /> {o.likesCount}
      </Button>
    ) : (
      <Button onClick={() => addBookOpinionLike(o.user.id, o.hasDislike)}>
        <LikeOutlined /> {o.likesCount}
      </Button>
    ),
    dislikes: o.hasDislike ? (
      <Button onClick={() => removeBookOpinionDislike(o.user.id)}>
        <DislikeTwoTone /> {o.dislikesCount}
      </Button>
    ) : (
      <Button onClick={() => addBookOpinionDislike(o.user.id, o.hasLike)}>
        <DislikeOutlined /> {o.dislikesCount}
      </Button>
    ),
  }));

  return (
    <div style={{ marginTop: '32px', alignItems: 'center' }}>
      <Title level={4}>Comments</Title>
      <List
        bordered
        itemLayout="vertical"
        dataSource={data}
        renderItem={(opinion) => (
          <List.Item key={opinion.key}>
            <List.Item.Meta avatar={opinion.avatar} title={opinion.title} />
            {opinion.description}
            <Space style={{ marginTop: 12 }} wrap>
              {opinion.grade}
              {opinion.likes}
              {opinion.dislikes}
            </Space>
          </List.Item>
        )}
      />
    </div>
  );
};

export default BookComments;
