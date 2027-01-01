import { translate } from 'app/language';
import { Avatar, Button, Card, ConfigProvider, Form, Input, Tabs, Typography, message } from 'antd';
import { LogoutOutlined, ReadOutlined, SafetyOutlined, UserOutlined } from '@ant-design/icons';
import { apiErrorKey, telegramLinkExpired } from 'api/instanceAxios';
import ChangeEmail from './ChangeEmail';
import TelegramSettings from './TelegramSettings';
import { StoryArchive } from 'components/stories/Stories';
import { getTelegram } from '../../../../telegram';
import ExternalLoginButtons from '../../ExternalLoginButtons';
import { useEffect, useRef, useState } from 'react';
import { isBadStatusCode, userApi } from 'api';
import { updateCurrentUserName, userSelectors, useAppDispatch, useAppSelector } from 'store';
import { getSessionGeneration } from '../../../../session';
import { Category, CategorySelect, favoriteCategoryLimit } from '../FavoriteCategories';
import axios from 'axios';
import styles from './EditProfile.module.css';

type Values = {
  userName: string;
  firstName: string;
  lastName: string;
  description: string;
  categories: Category[];
};
const bioLimit = 100;

function FieldCount({ name }: { name: 'description' | 'categories' }) {
  const count = Form.useWatch(name)?.length ?? 0;

  return (
    <span className={styles.count}>
      {name === 'description' ? `${count} / ${bioLimit}` : `${count} из ${favoriteCategoryLimit}`}
    </span>
  );
}

const EditProfile: React.FC<{
  avatarDataBase64?: string | null;
  userName: string;
  firstName?: string | null;
  lastName?: string | null;
  description?: string;
  categories: Category[];
  onEditProfile: (
    userName: string,
    description: string,
    firstName: string,
    lastName: string,
  ) => void;
  onEditCategories: (categories: Category[]) => void;
  onClose: () => void;
  onSignOut?: () => void;
  onTour?: () => void;
  signingOut?: boolean;
}> = ({
  avatarDataBase64,
  userName,
  firstName,
  lastName,
  description,
  categories,
  onEditProfile,
  onEditCategories,
  onClose,
  onSignOut,
  onTour,
  signingOut,
}) => {
  const [loading, setLoading] = useState(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);
  const currentUser = useAppSelector(userSelectors.curUser);
  const dispatch = useAppDispatch();
  const save = async (values: Values) => {
    const generation = getSessionGeneration();
    const submittedFrom = window.location.href;
    setLoading(true);
    let profileSaved = false;
    try {
      const bio = values.description ?? '';
      const res = await userApi.updateUser(
        values.userName,
        bio,
        undefined,
        values.firstName ?? '',
        values.lastName ?? '',
      );
      if (generation !== getSessionGeneration()) return;
      if (isBadStatusCode(res.status)) throw new Error();
      onEditProfile(values.userName, bio, values.firstName ?? '', values.lastName ?? '');
      profileSaved = true;
      if (currentUser)
        dispatch(updateCurrentUserName({ id: currentUser.id, userName: values.userName }));
      const selected = values.categories ?? [];
      const categoryResponse = await userApi.updateFavoriteCategories(
        selected.map((category) => category.id),
      );
      if (generation !== getSessionGeneration()) return;
      if (isBadStatusCode(categoryResponse.status)) throw new Error();
      onEditCategories(selected);
      if (mounted.current && window.location.href === submittedFrom) onClose();
      message.success(translate('Profile changes have been saved successfully'), 6);
    } catch (error) {
      if (!profileSaved && axios.isAxiosError(error)) return;
      if (generation === getSessionGeneration())
        message.error(
          translate(
            profileSaved
              ? 'Profile saved, but favorite categories could not be saved'
              : 'The profile could not be changed',
          ),
          6,
        );
    } finally {
      setLoading(false);
    }
  };

  const params = new URLSearchParams(window.location.search);
  const linked = params.get('external') === 'success';
  const names = [firstName?.trim(), lastName?.trim()].filter(Boolean);
  const initials = names.map((name) => name?.[0]).join('') || userName[0];

  const profile = (
    <>
      {onSignOut && (
        <div className={styles.identity}>
          <Avatar
            size={48}
            className={styles.avatar}
            src={avatarDataBase64 ? `data:image/png;base64,${avatarDataBase64}` : undefined}
          >
            {initials?.toUpperCase()}
          </Avatar>
          <div className={styles.name}>
            {names.length > 0 && <strong>{names.join(' ')}</strong>}
            <span>@{userName}</span>
          </div>
          <ReadOutlined className={styles.book} aria-hidden />
        </div>
      )}
      <Form
        className={styles.form}
        disabled={loading || signingOut}
        onFinish={save}
        layout="vertical"
        initialValues={{
          userName,
          firstName: firstName ?? '',
          lastName: lastName ?? '',
          description: description ?? '',
          categories,
        }}
      >
        <Form.Item
          label={translate('Nickname')}
          extra={translate('A unique name that others can use to find you.')}
          name="userName"
          rules={[
            {
              required: true,
              pattern: /^[A-Za-z0-9_]{3,40}$/,
              message: translate(
                'Use 3 to 40 Latin letters, numbers or underscores for your nickname.',
              ),
            },
          ]}
        >
          <Input
            prefix={
              <span aria-hidden className={styles.prefix}>
                @
              </span>
            }
          />
        </Form.Item>
        <div className={styles.names}>
          <Form.Item label={translate('Name')} name="firstName">
            <Input maxLength={100} />
          </Form.Item>
          <Form.Item label={translate('Surname')} name="lastName">
            <Input maxLength={100} />
          </Form.Item>
        </div>
        <div className={styles.counted}>
          <Form.Item label={translate('About me')} name="description">
            <Input.TextArea
              maxLength={bioLimit}
              rows={2}
              placeholder={translate('What do you like to read?')}
            />
          </Form.Item>
          <FieldCount name="description" />
        </div>
        <div className={styles.counted}>
          <Form.Item label={translate('Favorite categories')} name="categories">
            <CategorySelect />
          </Form.Item>
          <FieldCount name="categories" />
        </div>
        <div className={styles.actions}>
          <Button disabled={loading} onClick={onClose}>
            {translate('Cancel')}
          </Button>
          <Button type="primary" htmlType="submit" loading={loading}>
            {translate('Save')}
          </Button>
        </div>
      </Form>
    </>
  );

  const account = (
    <div className={styles.account}>
      {params.has('errorCode') && (
        <p role="alert">
          {params.get('errorCode') === '1013'
            ? telegramLinkExpired
            : translate(apiErrorKey({ errorCode: Number(params.get('errorCode')) }))}
        </p>
      )}
      {linked && <p role="status">{translate('Account linked.')}</p>}
      {currentUser?.email && !currentUser.isDemo && (
        <ChangeEmail
          key={currentUser.id}
          email={currentUser.email}
          hasPassword={currentUser.hasPassword !== false}
        />
      )}
      <ExternalLoginButtons link disabled={signingOut}>
        {(telegramLink) =>
          currentUser &&
          !currentUser.isDemo && (
            <TelegramSettings
              key={'telegram-' + currentUser.id}
              webLink={telegramLink}
              userId={currentUser.id}
              userName={userName}
              disabled={signingOut}
            />
          )
        }
      </ExternalLoginButtons>
      <Button
        block
        danger
        type="text"
        icon={<LogoutOutlined aria-hidden />}
        className={styles.logout}
        onClick={onSignOut}
        disabled={loading}
        loading={signingOut}
      >
        {translate('Sign out on all devices')}
      </Button>
    </div>
  );

  return (
    <ConfigProvider
      theme={{
        token: { borderRadius: 10, controlHeight: 42 },
        components: { Form: { itemMarginBottom: 14, verticalLabelPadding: '0 0 5px' } },
      }}
    >
      <Card className={`page-card ${styles.settings}`}>
        <Typography.Title level={2}>
          {translate(onSignOut ? 'Settings' : 'Edit profile')}
        </Typography.Title>
        {onSignOut ? (
          <Tabs
            className={styles.tabs}
            defaultActiveKey={
              linked || params.has('errorCode') || getTelegram()?.initData ? 'account' : 'profile'
            }
            items={[
              {
                key: 'profile',
                label: translate('Profile'),
                icon: <UserOutlined aria-hidden />,
                children: profile,
                disabled: signingOut,
              },
              {
                key: 'account',
                label: translate('Account'),
                icon: <SafetyOutlined aria-hidden />,
                children: account,
                disabled: loading,
              },
            ]}
          />
        ) : (
          profile
        )}
        {onSignOut && <StoryArchive />}
        {onTour && (
          <Button
            block
            type="text"
            icon={<ReadOutlined aria-hidden />}
            className={styles.tour}
            onClick={onTour}
            disabled={loading || signingOut}
          >
            Пройти знакомство с сайтом
          </Button>
        )}
      </Card>
    </ConfigProvider>
  );
};

export default EditProfile;
