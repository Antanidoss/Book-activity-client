import { TelegramShare } from '../../common/TelegramShare';
import { formatFollowCount, translate } from 'app/language';
import { Avatar, Button, Card, Image, Space, Typography, Upload, message } from 'antd';
import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROUT_PAGE_NAME } from 'common';
import { setTourStatus } from 'app/tourStatus';
import { EditOutlined, UserOutlined } from '@ant-design/icons';
import { sharedObserver } from 'components/common/sharedObserver';
import Quotes from 'components/common/Quotes';
import { ProfilePosts } from 'components/feed';
import { useQuery } from '../../../hoc/useQuery';
import { activeBooksStatisticApi, userApi, ActiveBooksStatistic, isBadStatusCode } from 'api';
import { updateCurrentUserAvatar, userSelectors, useAppDispatch, useAppSelector } from 'store';
import { useReadingTimeZone } from 'components/diary/ReadingTimeZone';
import { getSessionGeneration } from '../../../session';
import { useLazyQuery } from '@apollo/client';
import { GetUserProfile } from 'query/users/models';
import { GET_USER_PROFILE } from 'query';
import ReadingCalendarStatistic from '../../activeBooksStatistic/ReadingCalendarStatistic';
import DetailedStatistics from '../../activeBooksStatistic/DetailedStatistics';
import { CustomSpin, SubUnsubButton } from 'commonComponents';
import EditProfile from './editProfile/EditProfile';
import FollowUsers from './FollowUsers';
import FavoriteCategories from './FavoriteCategories';
import ProfileReviews from './ProfileReviews';
import ReaderDna from 'components/dna/ReaderDna';
import DiaryPanel from 'components/diary/DiaryPanel';
import ProfileBooks from './ProfileBooks';
import ProfileAchievements from './ProfileAchievements';
import styles from './index.module.css';
import ImageCropModal from 'components/common/ImageCropModal';

const { Paragraph, Title } = Typography;

const observeSection = sharedObserver({ rootMargin: '180px 0px' });

function ProfileSection({
  id,
  label,
  height,
  reveal,
  children,
}: React.PropsWithChildren<{
  id: string;
  label: string;
  height: number;
  reveal?: boolean;
}>) {
  const section = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(() => !!reveal || typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (shown || !section.current) return;
    if (reveal) {
      setShown(true);

      return;
    }

    return observeSection(section.current, (entry) => {
      if (entry.isIntersecting) setShown(true);
    });
  }, [shown, reveal]);

  return (
    <div
      id={id}
      ref={section}
      tabIndex={shown ? undefined : 0}
      role={shown ? undefined : 'group'}
      aria-label={shown ? undefined : label}
      onFocus={shown ? undefined : () => setShown(true)}
      style={shown ? undefined : { minHeight: height }}
    >
      {shown && children}
    </div>
  );
}

const Profile: React.FC = () => {
  const query = useQuery();
  const location = useLocation();
  const navigate = useNavigate();
  const isSettings = location.pathname === ROUT_PAGE_NAME.USER_SETTINGS;
  const currentUser = useAppSelector(userSelectors.curUser);
  const dispatch = useAppDispatch();
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [avatarCandidate, setAvatarCandidate] = useState<{
    file: File;
    userId: string;
    generation: number;
  }>();
  const [editing, setEditing] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const [followList, setFollowList] = useState<'followers' | 'following'>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [statisticsFailed, setStatisticsFailed] = useState(false);
  const [dnaVersion, setDnaVersion] = useState(0);
  const [statisticsAttempt, setStatisticsAttempt] = useState(0);
  const [activeBooksStatistic, setActiveBooksStatistic] = useState<ActiveBooksStatistic>();
  const [userProfile, setUserProfile] = useState<GetUserProfile>();

  const [getUserProfile] = useLazyQuery<GetUserProfile>(GET_USER_PROFILE);
  const userId = isSettings ? currentUser?.id : (query.get('userId') ?? currentUser?.id);

  const zone = useReadingTimeZone(currentUser?.id === userId);

  useEffect(() => {
    if (zone === undefined) return;

    let active = true;
    setActiveBooksStatistic(undefined);
    setStatisticsFailed(false);
    if (userId && !isSettings) {
      void activeBooksStatisticApi
        .getActiveBooksStatistic(userId, true)
        .then(({ data }) => {
          if (active) setActiveBooksStatistic(data);
        })
        .catch(() => {
          if (active) setStatisticsFailed(true);
        });
    }

    return () => {
      active = false;
    };
  }, [userId, isSettings, statisticsAttempt, zone]);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      setError(true);

      return;
    }

    let active = true;
    setLoading(true);
    setError(false);

    void getUserProfile({ variables: { userId }, fetchPolicy: 'network-only' })
      .then((resGetUserProfile) => {
        if (!active) return;
        if (resGetUserProfile.error || !resGetUserProfile.data?.userById) {
          throw new Error('Profile unavailable');
        }

        setUserProfile(resGetUserProfile.data);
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
  }, [userId, currentUser?.id, getUserProfile, attempt, isSettings]);

  const changeSubscription = async (userId: string, isSubscribed: boolean) => {
    const res = await (isSubscribed
      ? userApi.subscribeToUser(userId)
      : userApi.unsubscribeUser(userId));
    if (isBadStatusCode(res.status)) return false;
    setUserProfile((previous) => {
      if (previous && previous.userById.id === currentUser?.id && userId !== currentUser.id) {
        return {
          ...previous,
          userById: {
            ...previous.userById,
            subscriptionsCount: previous.userById.subscriptionsCount + (isSubscribed ? 1 : -1),
          },
        };
      }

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

  const onEditProfile = (
    userName: string,
    description: string,
    firstName: string,
    lastName: string,
  ) => {
    setUserProfile((previous) =>
      previous && previous.userById.id === currentUser?.id
        ? {
            ...previous,
            userById: { ...previous.userById, userName, description, firstName, lastName },
          }
        : previous,
    );
  };

  const changeAvatar = async (file?: File) => {
    if (!file || !userProfile || !currentUser || userProfile.userById.id !== currentUser.id) return;
    if (!file.type.startsWith('image/') || file.size === 0 || file.size > 5 * 1024 * 1024) {
      message.error(translate('Please select an image up to 5 MB'));

      return;
    }

    const generation = getSessionGeneration();
    setAvatarLoading(true);
    try {
      const image = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      if (generation !== getSessionGeneration()) return;
      const res = await userApi.updateUser(
        userProfile.userById.userName,
        userProfile.userById.description,
        file,
        userProfile.userById.firstName ?? '',
        userProfile.userById.lastName ?? '',
      );
      if (generation !== getSessionGeneration()) return;
      if (isBadStatusCode(res.status)) throw new Error();
      setUserProfile((previous) =>
        previous?.userById.id === currentUser.id
          ? { ...previous, userById: { ...previous.userById, avatarDataBase64: image } }
          : previous,
      );
      dispatch(updateCurrentUserAvatar({ id: currentUser.id, avatarImage: image }));
      message.success(translate('Profile changes have been saved successfully'), 6);
    } catch {
      if (generation === getSessionGeneration())
        message.error(translate('The profile could not be changed'), 6);
    } finally {
      setAvatarLoading(false);
    }
  };

  if (loading) return <CustomSpin loading={loading} />;
  if (error)
    return (
      <div>
        {translate('Could not load profile.')}{' '}
        <Button onClick={() => setAttempt((n) => n + 1)}>{translate('Try again')}</Button>
      </div>
    );

  const profile = userProfile?.userById;

  if ((editing || isSettings) && profile && currentUser?.id === profile.id)
    return (
      <EditProfile
        avatarDataBase64={profile.avatarDataBase64}
        userName={profile.userName}
        firstName={profile.firstName}
        lastName={profile.lastName}
        description={profile.description}
        categories={profile.favoriteCategories ?? []}
        onEditProfile={onEditProfile}
        onEditCategories={(categories) =>
          setUserProfile((previous) =>
            previous?.userById.id === profile.id
              ? { ...previous, userById: { ...previous.userById, favoriteCategories: categories } }
              : previous,
          )
        }
        onClose={() => {
          setEditing(false);
          if (isSettings) navigate(ROUT_PAGE_NAME.USER_PROFILE);
        }}
        signingOut={signingOut}
        onTour={
          isSettings
            ? () => {
                setTourStatus(profile.id, 'pending');
                navigate(ROUT_PAGE_NAME.ALL_BOOKS);
              }
            : undefined
        }
        onSignOut={
          isSettings
            ? async () => {
                setSigningOut(true);
                try {
                  if (await userApi.logout()) navigate(ROUT_PAGE_NAME.USER_LOGIN);
                } catch {
                  /* The API reports errors. */
                } finally {
                  setSigningOut(false);
                }
              }
            : undefined
        }
      />
    );

  return (
    <div className={styles.page} key={`${profile?.id}:${currentUser?.id}`}>
      <ImageCropModal
        file={
          avatarCandidate &&
          avatarCandidate.userId === profile?.id &&
          avatarCandidate.generation === getSessionGeneration()
            ? avatarCandidate.file
            : undefined
        }
        circle
        onCancel={() => setAvatarCandidate(undefined)}
        onConfirm={(file) => {
          if (
            avatarCandidate?.generation === getSessionGeneration() &&
            avatarCandidate.userId === currentUser?.id &&
            avatarCandidate.userId === profile?.id
          )
            void changeAvatar(file);
          setAvatarCandidate(undefined);
        }}
      />
      <div className={styles.hero}>
        <Card className={`page-card ${styles.profileCard}`}>
          <div className={styles.avatarRow}>
            {profile?.avatarDataBase64 ? (
              <Avatar
                size={170}
                className={styles.avatar}
                src={
                  <Image
                    preview={false}
                    src={`data:image/png;base64,${profile.avatarDataBase64}`}
                  />
                }
              />
            ) : (
              <Avatar size={170} icon={<UserOutlined />} className={styles.avatar} />
            )}

            {currentUser?.id === profile?.id && (
              <Upload
                className={styles.editAvatar}
                accept="image/*"
                showUploadList={false}
                disabled={editing || avatarLoading}
                beforeUpload={(file) => {
                  if (!file.type.startsWith('image/') || !file.size || file.size > 5 * 1024 * 1024)
                    message.error(translate('Please select an image up to 5 MB'));
                  else if (currentUser)
                    setAvatarCandidate({
                      file,
                      userId: currentUser.id,
                      generation: getSessionGeneration(),
                    });

                  return Upload.LIST_IGNORE;
                }}
              >
                <Button
                  type="text"
                  icon={<EditOutlined />}
                  aria-label={translate('Edit avatar')}
                  loading={avatarLoading}
                  disabled={editing}
                />
              </Upload>
            )}
          </div>

          <div className={styles.nameRow}>
            <Title level={2} style={{ marginBottom: 8 }}>
              {[profile?.firstName, profile?.lastName].filter(Boolean).join(' ') ||
                profile?.userName}
            </Title>
            {profile?.userName && (
              <div>
                @{profile.userName} <TelegramShare kind="profile" id={profile.id} />
              </div>
            )}
          </div>

          {profile?.description && (
            <Paragraph style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
              {profile.description}
            </Paragraph>
          )}

          {profile && <FavoriteCategories categories={profile.favoriteCategories ?? []} />}

          <div className={styles.stats}>
            <button className={styles.statChip} onClick={() => setFollowList('followers')}>
              {formatFollowCount(profile?.subscribersCount ?? 0, 'followers')}
            </button>
            <button className={styles.statChip} onClick={() => setFollowList('following')}>
              {formatFollowCount(profile?.subscriptionsCount ?? 0, 'following')}
            </button>
          </div>

          {profile && (
            <ProfileAchievements
              key={`${profile.id}:${profile.id === currentUser?.id}:${statisticsAttempt}`}
              userId={profile.id}
              isOwner={profile.id === currentUser?.id}
            />
          )}

          <div style={{ marginTop: 20 }}>
            {profile && currentUser?.id === profile.id && (
              <Button disabled={avatarLoading} onClick={() => setEditing(true)}>
                {translate('Edit profile')}
              </Button>
            )}
            {profile && currentUser?.id !== profile.id && (
              <SubUnsubButton
                userId={profile.id}
                unsubscribeUser={(userId) => changeSubscription(userId, false)}
                subscribeToUser={(userId) => changeSubscription(userId, true)}
                isSubscription={profile.isSubscribed}
              />
            )}
          </div>
        </Card>

        {!statisticsFailed && !activeBooksStatistic && (
          <div aria-busy="true" style={{ minHeight: 420 }} />
        )}
        {statisticsFailed && (
          <Card className="page-card">
            <p role="alert" style={{ marginTop: 0 }}>
              {translate('Could not load statistics.')}
            </p>
            <Button onClick={() => setStatisticsAttempt((n) => n + 1)}>
              {translate('Try again')}
            </Button>
          </Card>
        )}
        {activeBooksStatistic && profile && (
          <Card className="page-card">
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              <div>
                <Title level={3} style={{ marginTop: 0, marginBottom: 8 }}>
                  {translate('Reading momentum')}
                </Title>
                <Paragraph style={{ marginBottom: 0 }}>
                  {translate('A quick snapshot of recent consistency and reading intensity.')}
                </Paragraph>
              </div>

              <ReadingCalendarStatistic
                statistic={activeBooksStatistic}
                userId={profile.id}
                isOwner={currentUser?.id === profile.id}
              />
              <DetailedStatistics userId={profile.id} isOwner={currentUser?.id === profile.id} />
            </Space>
          </Card>
        )}
      </div>

      {profile && currentUser?.id === profile.id && userId === profile.id && !isSettings && (
        <ProfileSection
          id="profile-dna"
          label={'ДНК читателя'}
          height={340}
          reveal={location.hash === '#reader-dna'}
        >
          <ReaderDna key={`${profile.id}:${dnaVersion}`} />
        </ProfileSection>
      )}
      {profile && currentUser?.id === profile.id && (
        <ProfileSection id="profile-goals" label={translate('My goals')} height={300}>
          <Card className="page-card">
            <DiaryPanel
              key={profile.id}
              profile
              onGoalsSaved={() => setStatisticsAttempt((n) => n + 1)}
            />
          </Card>
        </ProfileSection>
      )}
      {profile && (
        <ProfileSection id="profile-shelves" label={translate('Reading status')} height={350}>
          <ProfileBooks
            key={`${profile.id}:${currentUser?.id}`}
            userId={profile.id}
            isOwner={currentUser?.id === profile.id}
          />
        </ProfileSection>
      )}
      {profile && (
        <ProfileSection
          id="profile-posts"
          label={'Посты'}
          height={240}
          reveal={history.state?.profilePosts?.userId === profile.id}
        >
          <ProfilePosts key={profile.id} userId={profile.id} />
        </ProfileSection>
      )}

      {profile && (
        <ProfileSection id="profile-reviews" label={'Отзывы на книги'} height={240}>
          <Card className="page-card">
            <ProfileReviews
              key={profile.id}
              userId={profile.id}
              onChanged={() => setDnaVersion((n) => n + 1)}
            />
          </Card>
        </ProfileSection>
      )}

      {followList && profile && (
        <FollowUsers
          userId={profile.id}
          list={followList}
          currentUserId={currentUser?.id}
          changeSubscription={changeSubscription}
          onClose={() => setFollowList(undefined)}
        />
      )}

      <ProfileSection id="profile-quotes" label={translate('Quotes')} height={180}>
        <Card className="page-card">
          {profile && <Quotes key={profile.id} userId={profile.id} loadMore />}
        </Card>
      </ProfileSection>
    </div>
  );
};

export default Profile;
