import { translate, useLanguage } from 'app/language';
import { Avatar, Button, Card, Image, Space, Typography } from 'antd';
import React, { useCallback, useEffect, useState } from 'react';
import { UserOutlined } from '@ant-design/icons';
import BookNotes from './bookNotes/BookNotes';
import { useQuery } from '../../../hoc/useQuery';
import { activeBooksStatisticApi, userApi, ActiveBooksStatistic, isBadStatusCode } from 'api';
import { userSelectors, useAppSelector } from 'store';
import { useLazyQuery } from '@apollo/client';
import { GetUserProfile } from 'query/users/models';
import { GetLastBookNotesType, GET_USER_PROFILE, GET_LAST_BOOK_NOTES } from 'query';
import ReadingCalendarStatistic from '../../activeBooksStatistic/ReadingCalendarStatistic';
import { CustomSpin, SubUnsubButton } from 'commonComponents';
import EditProfile from './editProfile/EditProfile';
import AboutMe from './aboutMe/AboutMe';
import FollowUsers from './FollowUsers';
import styles from './index.module.css';

const { Paragraph, Title } = Typography;

const Profile: React.FC = () => {
  useLanguage();
  const query = useQuery();
  const currentUser = useAppSelector(userSelectors.curUser);

  const [followList, setFollowList] = useState<'followers' | 'following'>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [activeBooksStatistic, setActiveBooksStatistic] = useState<ActiveBooksStatistic>();
  const [userProfile, setUserProfile] = useState<GetUserProfile>();
  const [bookNotes, setBookNotes] = useState<GetLastBookNotesType>();

  const [getUserProfile] = useLazyQuery<GetUserProfile>(GET_USER_PROFILE);
  const [getBookNotes] = useLazyQuery<GetLastBookNotesType>(GET_LAST_BOOK_NOTES);

  useEffect(() => {
    const userId = query.get('userId') ?? currentUser?.id;
    if (!userId) {
      setLoading(false);
      setError(true);
      return;
    }
    let active = true;
    setLoading(true);
    setError(false);

    Promise.all([
      activeBooksStatisticApi.getActiveBooksStatistic(userId),
      getUserProfile({ variables: { userId }, fetchPolicy: 'network-only' }),
      getBookNotes({ variables: { userId, take: 4 }, fetchPolicy: 'network-only' }),
    ])
      .then(([resGetActiveBooksStatistic, resGetUserProfile, resGetBookNotes]) => {
        if (!active) return;
        if (
          resGetUserProfile.error ||
          resGetBookNotes.error ||
          !resGetUserProfile.data?.userById ||
          !resGetBookNotes.data
        ) {
          throw new Error('Profile unavailable');
        }
        setActiveBooksStatistic(resGetActiveBooksStatistic.data);
        setUserProfile(resGetUserProfile.data);
        setBookNotes(resGetBookNotes.data);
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
  }, [currentUser?.id, getBookNotes, getUserProfile, query, attempt]);

  const changeSubscription = async (userId: string, isSubscribed: boolean) => {
    const res = await (isSubscribed
      ? userApi.subscribeToUser(userId)
      : userApi.unsubscribeUser(userId));
    if (isBadStatusCode(res.status)) return false;
    setUserProfile((previous) => {
      if (
        !previous ||
        previous.userById.id !== userId ||
        previous.userById.isSubscribed === isSubscribed
      )
        return previous;
      return {
        ...previous,
        userById: {
          ...previous.userById,
          isSubscribed,
          subscribersCount: previous.userById.subscribersCount + (isSubscribed ? 1 : -1),
        },
      };
    });
    return true;
  };

  const onEditProfile = useCallback(
    (userName: string, description: string) => {
      setUserProfile({
        ...userProfile,
        userById: {
          ...userProfile!.userById,
          userName,
          description,
        },
      });
    },
    [userProfile],
  );

  if (loading) return <CustomSpin loading={loading} />;
  if (error)
    return (
      <div>{translate("Could not load profile.")} <Button onClick={() => setAttempt((n) => n + 1)}>{translate("Try again")}</Button>
      </div>
    );

  const profile = userProfile?.userById;

  return (
    <div className={styles.page}>
      <div className={styles.hero}>
        <Card className={`page-card ${styles.profileCard}`}>
          {profile?.avatarDataBase64 ? (
            <Avatar
              size={170}
              className={styles.avatar}
              src={
                <Image preview={false} src={`data:image/png;base64,${profile.avatarDataBase64}`} />
              }
            />
          ) : (
            <Avatar size={170} icon={<UserOutlined />} className={styles.avatar} />
          )}

          <Title level={2} style={{ marginBottom: 8 }}>
            {profile?.userName}
          </Title>
          <Paragraph>{profile?.description || translate("This reader has not added a bio yet.")}</Paragraph>

          <div className={styles.stats}>
            <button className={styles.statChip} onClick={() => setFollowList('followers')}>
              {profile?.subscribersCount} {translate('followers')}
            </button>
            <button className={styles.statChip} onClick={() => setFollowList('following')}>
              {profile?.subscriptionsCount} {translate('following')}
            </button>
          </div>

          <div style={{ marginTop: 20 }}>
            {currentUser?.id === profile?.id ? (
              <EditProfile
                userName={profile!.userName}
                description={profile!.description}
                onEditProfile={onEditProfile}
              />
            ) : (
              <SubUnsubButton
                userId={profile!.id}
                unsubscribeUser={(userId) => changeSubscription(userId, false)}
                subscribeToUser={(userId) => changeSubscription(userId, true)}
                isSubscription={profile!.isSubscribed}
              />
            )}
          </div>
        </Card>

        <Card className={`page-card ${styles.calendarCard}`}>
          <Space direction="vertical" size={16} style={{ width: '100%' }}>
            <div>
              <Title level={3} style={{ marginTop: 0, marginBottom: 8 }}>{translate("Reading momentum")}
              </Title>
              <Paragraph style={{ marginBottom: 0 }}>{translate("A quick snapshot of recent consistency and reading intensity.")}
              </Paragraph>
            </div>

            <ReadingCalendarStatistic
              statistic={activeBooksStatistic as ActiveBooksStatistic}
              userId={profile?.id}
            />
          </Space>
        </Card>
      </div>

      {followList && profile && (
        <FollowUsers userId={profile.id} list={followList} onClose={() => setFollowList(undefined)} />
      )}

      <Card className={`page-card ${styles.aboutCard}`}>
        <AboutMe aboutMe={profile?.description} />
      </Card>

      <Card className={`page-card ${styles.notesCard}`}>
        <BookNotes getLastBookNotes={bookNotes as GetLastBookNotesType} />
      </Card>
    </div>
  );
};

export default Profile;
