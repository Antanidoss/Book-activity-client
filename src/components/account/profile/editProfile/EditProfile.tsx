import { translate, useLanguage } from 'app/language';
import { Button, Card, Form, Input, Space, Typography, message } from 'antd';
import { apiErrorKey } from 'api/instanceAxios';
import ExternalLoginButtons from '../../ExternalLoginButtons';
import { useState } from 'react';
import { isBadStatusCode, userApi } from 'api';
import { updateCurrentUserName, userSelectors, useAppDispatch, useAppSelector } from 'store';
import { getSessionGeneration } from '../../../../session';
import { Category, CategorySelect } from '../FavoriteCategories';

type Values = { userName: string; description: string; categories: Category[] };
const EditProfile: React.FC<{
  userName: string;
  description?: string;
  categories: Category[];
  onEditProfile: (userName: string, description: string) => void;
  onEditCategories: (categories: Category[]) => void;
  onClose: () => void;
  onSignOut?: () => void;
  signingOut?: boolean;
}> = ({
  userName,
  description,
  categories,
  onEditProfile,
  onEditCategories,
  onClose,
  onSignOut,
  signingOut,
}) => {
  useLanguage();
  const [loading, setLoading] = useState(false);
  const currentUser = useAppSelector(userSelectors.curUser);
  const dispatch = useAppDispatch();
  const save = async (values: Values) => {
    const generation = getSessionGeneration();
    setLoading(true);
    let profileSaved = false;
    try {
      const bio = values.description ?? '';
      const res = await userApi.updateUser(values.userName, bio);
      if (generation !== getSessionGeneration()) return;
      if (isBadStatusCode(res.status)) throw new Error();
      onEditProfile(values.userName, bio);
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
      onClose();
      message.success(translate('Profile changes have been saved successfully'), 6);
    } catch {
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
      <Form
        disabled={loading || signingOut}
        onFinish={save}
        layout="vertical"
        initialValues={{ userName, description: description ?? '', categories }}
      >
        <Form.Item
          label={translate('Name')}
          name="userName"
          rules={[
            { required: true, whitespace: true, message: translate('Please input your name!') },
          ]}
        >
          <Input />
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
