import { translate } from 'app/language';
import { Button, Card, Form, Input, Typography, Upload, message } from 'antd';
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import ImageCropModal from 'components/common/ImageCropModal';
import { userApi } from 'api';
import { ROUT_PAGE_NAME } from 'common';

const { Paragraph, Title } = Typography;

const Registration: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo =
    typeof location.state?.returnTo === 'string' &&
    location.state.returnTo.startsWith('/') &&
    !location.state.returnTo.startsWith('//')
      ? location.state.returnTo
      : ROUT_PAGE_NAME.ALL_BOOKS;

  const [loading, setLoading] = useState(false);
  const requestVersion = useRef(0);
  useEffect(
    () => () => {
      requestVersion.current++;
    },
    [],
  );
  const [avatar, setAvatar] = useState<File>();
  const [candidate, setCandidate] = useState<File>();
  const [avatarUrl, setAvatarUrl] = useState('');
  useEffect(() => {
    if (!avatar) return;
    const url = URL.createObjectURL(avatar);
    setAvatarUrl(url);

    return () => URL.revokeObjectURL(url);
  }, [avatar]);

  type RegisterDataType = {
    userName: string;
    firstName?: string;
    lastName?: string;
    email: string;
    password: string;
  };

  const onFinish = (values: RegisterDataType) => {
    const version = ++requestVersion.current;
    setLoading(true);

    userApi
      .addUser(
        values.userName,
        values.email,
        values.password,
        avatar,
        values.firstName,
        values.lastName,
      )
      .then((response) => {
        if (version !== requestVersion.current) return;
        if (response.success) {
          navigate(ROUT_PAGE_NAME.USER_LOGIN, {
            replace: true,
            state: { returnTo, registered: true },
          });

          return;
        }

        setLoading(false);
      })
      .catch(() => {
        if (version === requestVersion.current) setLoading(false);
      });
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0' }}>
      <Card className="page-card" style={{ width: '100%', maxWidth: 720, padding: 12 }}>
        <Title level={2} style={{ marginTop: 0, marginBottom: 8 }}>
          {translate('Create your reader profile')}
        </Title>
        <Paragraph style={{ marginBottom: 28 }}>
          {translate(
            'Join the app to track books, write notes, rate titles, and connect with other readers.',
          )}
        </Paragraph>

        <Form layout="vertical" onFinish={onFinish}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
              gap: 24,
              alignItems: 'start',
            }}
          >
            <div>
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
                <Input size="large" />
              </Form.Item>

              <Form.Item label={translate('Name')} name="firstName">
                <Input size="large" maxLength={100} />
              </Form.Item>
              <Form.Item label={translate('Surname')} name="lastName">
                <Input size="large" maxLength={100} />
              </Form.Item>

              <Form.Item
                label={translate('Email')}
                name="email"
                rules={[{ required: true, message: translate('Please input your email!') }]}
              >
                <Input type="email" size="large" />
              </Form.Item>

              <Form.Item
                label={translate('Password')}
                name="password"
                rules={[
                  { required: true, message: translate('Please input your password!') },
                  { min: 12, message: translate('Use at least 12 characters.') },
                ]}
              >
                <Input.Password size="large" />
              </Form.Item>
            </div>

            <div>
              <div>{translate('Avatar')}</div>
              <Upload
                accept="image/*"
                showUploadList={false}
                beforeUpload={(file) => {
                  if (!file.type.startsWith('image/') || !file.size || file.size > 5 * 1024 * 1024)
                    message.error(translate('Please select an image up to 5 MB'));
                  else setCandidate(file);

                  return Upload.LIST_IGNORE;
                }}
              >
                <Button>{translate('Upload avatar')}</Button>
              </Upload>
              {avatarUrl && (
                <img
                  src={avatarUrl}
                  alt={translate('Uploaded preview')}
                  style={{
                    display: 'block',
                    width: 100,
                    height: 100,
                    borderRadius: '50%',
                    objectFit: 'cover',
                    marginTop: 8,
                  }}
                />
              )}
              <ImageCropModal
                circle
                file={candidate}
                onCancel={() => setCandidate(undefined)}
                onConfirm={(file) => {
                  setAvatar(file);
                  setCandidate(undefined);
                }}
              />
            </div>
          </div>

          <Form.Item style={{ marginBottom: 12 }}>
            <Button
              type="primary"
              htmlType="submit"
              shape="round"
              loading={loading}
              block
              size="large"
            >
              {translate('Register')}
            </Button>
          </Form.Item>

          <Form.Item style={{ textAlign: 'center', marginBottom: 0 }}>
            <Link to={ROUT_PAGE_NAME.USER_LOGIN} state={{ returnTo }}>
              {translate('I already have an account')}
            </Link>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};

export default Registration;
