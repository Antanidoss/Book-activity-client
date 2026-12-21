import { translate } from 'app/language';
import { Button, Card, Form, Input, Space, Typography, message } from 'antd';
import { apiErrorKey } from 'api/instanceAxios';
import ChangeEmail from './ChangeEmail';
import ExternalLoginButtons from '../../ExternalLoginButtons';
import { useEffect, useRef, useState } from 'react';
import { isBadStatusCode, userApi } from 'api';
import { updateCurrentUserName, userSelectors, useAppDispatch, useAppSelector } from 'store';
import { getSessionGeneration } from '../../../../session';
import { Category, CategorySelect } from '../FavoriteCategories';
import axios from 'axios';

type Values = {
  userName: string;
  firstName: string;
  lastName: string;
  description: string;
  categories: Category[];
};
const EditProfile: React.FC<{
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

  return (
    <Card className="page-card" style={{ maxWidth: 600, margin: '0 auto' }}>
      <Typography.Title level={2}>
        {translate(onSignOut ? 'Profile settings' : 'Edit profile')}
      </Typography.Title>
      {onTour && (
        <Button onClick={onTour} disabled={loading || signingOut} style={{ marginBottom: 16 }}>
          Пройти знакомство с сайтом
        </Button>
      )}
      <Form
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
          <Input />
        </Form.Item>
        <Form.Item label={translate('Name')} name="firstName">
          <Input maxLength={100} />
        </Form.Item>
        <Form.Item label={translate('Surname')} name="lastName">
          <Input maxLength={100} />
        </Form.Item>
        <Form.Item label={translate('Favorite categories')} name="categories">
          <CategorySelect />
        </Form.Item>
        <Form.Item label={translate('About me')} name="description">
          <Input.TextArea maxLength={100} rows={4} />
        </Form.Item>
        <Space>
          <Button type="primary" htmlType="submit" loading={loading}>
            {translate('Save')}
          </Button>
          <Button disabled={loading} onClick={onClose}>
            {translate('Cancel')}
          </Button>
        </Space>
      </Form>
      {onSignOut && currentUser?.email && !currentUser.isDemo && (
        <ChangeEmail
          key={currentUser.id}
          email={currentUser.email}
          hasPassword={currentUser.hasPassword !== false}
        />
      )}
      {onSignOut && (
        <div>
          {params.has('errorCode') && (
            <p role="alert">
              {translate(apiErrorKey({ errorCode: Number(params.get('errorCode')) }))}
            </p>
          )}
          {params.get('external') === 'success' && (
            <p role="status">{translate('Account linked.')}</p>
          )}
          <ExternalLoginButtons link />
        </div>
      )}
      {onSignOut && (
        <Button
          style={{ marginTop: 24 }}
          onClick={onSignOut}
          disabled={loading}
          loading={signingOut}
        >
          {translate('Sign out on all devices')}
        </Button>
      )}
    </Card>
  );
};

export default EditProfile;
