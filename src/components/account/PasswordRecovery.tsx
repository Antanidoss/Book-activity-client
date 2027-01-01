import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Button, Card, Form, Input, Typography } from 'antd';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { userApi } from 'api';
import { translate } from 'app/language';
import { ROUT_PAGE_NAME } from 'common';
import { notifyOtherTabs, recheckSession } from '../../session';
import { getTelegram } from '../../telegram';

function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  const submit = async ({ email }: { email: string }) => {
    setPending(true);
    try {
      await userApi.requestPasswordReset(email.trim());
      setSent(true);
    } catch {
      // The API interceptor displays a localized error and the form stays available.
    } finally {
      setPending(false);
    }
  };

  if (sent) {
    return (
      <>
        <Typography.Paragraph role="status">
          {translate(
            'If this email belongs to a reader account with a password, we will send a reset link.',
          )}
        </Typography.Paragraph>
        <Button onClick={() => setSent(false)}>{translate('Use another email address')}</Button>
      </>
    );
  }

  return (
    <Form layout="vertical" onFinish={submit}>
      <Typography.Paragraph>
        {translate('If you signed up with Google or Yandex, sign in with that provider.')}
      </Typography.Paragraph>
      <Form.Item
        name="email"
        label={translate('Email')}
        rules={[
          { required: true, type: 'email', message: translate('Enter a valid email address.') },
        ]}
      >
        <Input type="email" autoComplete="email" maxLength={254} />
      </Form.Item>
      <Button type="primary" htmlType="submit" loading={pending}>
        {translate('Send reset link')}
      </Button>
    </Form>
  );
}

function ResetPassword() {
  const location = useLocation();
  const navigate = useNavigate();
  const [credentials, setCredentials] = useState<{ userId: string; token: string } | null>(null);
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  const [pending, setPending] = useState(false);

  useLayoutEffect(() => {
    if (!location.hash) return;
    const params = new URLSearchParams(location.hash.slice(1));
    const userId = params.get('userId');
    const token = params.get('token');
    generation.current++;
    setPending(false);
    setCredentials(userId && token ? { userId, token } : null);
    void navigate(ROUT_PAGE_NAME.RESET_PASSWORD, { replace: true });
  }, [location.hash, navigate]);

  const submit = async ({ password }: { password: string }) => {
    if (!credentials) return;
    const version = generation.current;
    setPending(true);
    try {
      await userApi.resetPassword(credentials.userId, credentials.token, password);
      notifyOtherTabs();
      if (version === generation.current) {
        setCredentials(null);
        void navigate(ROUT_PAGE_NAME.RESET_PASSWORD, {
          replace: true,
          state: { passwordChanged: true },
        });
      }

      recheckSession();
    } catch (error) {
      if (
        version === generation.current &&
        axios.isAxiosError(error) &&
        error.response?.data?.errorCode === 1008
      ) {
        setCredentials(null);
      }
    } finally {
      if (version === generation.current) setPending(false);
    }
  };

  if (location.state?.passwordChanged && !credentials && !location.hash)
    return (
      <Typography.Paragraph role="status">
        {translate('Password changed. Sign in with your new password.')}
      </Typography.Paragraph>
    );
  if (!credentials)
    return (
      <>
        <Typography.Paragraph role="alert">
          {translate('This reset link is invalid or has expired. Request a new one.')}
        </Typography.Paragraph>
        <Link to={ROUT_PAGE_NAME.FORGOT_PASSWORD}>{translate('Request a new link')}</Link>
      </>
    );

  return (
    <Form key={credentials.token} layout="vertical" onFinish={submit}>
      <Form.Item
        name="password"
        label={translate('New password')}
        extra={translate('Use at least 12 characters.')}
        rules={[{ required: true, min: 12, message: translate('Use at least 12 characters.') }]}
      >
        <Input.Password autoComplete="new-password" maxLength={1024} />
      </Form.Item>
      <Form.Item
        name="confirm"
        label={translate('Confirm new password')}
        dependencies={['password']}
        rules={[
          ({ getFieldValue }) => ({
            validator(_, value) {
              return value && value === getFieldValue('password')
                ? Promise.resolve()
                : Promise.reject(new Error(translate('The passwords must match.')));
            },
          }),
        ]}
      >
        <Input.Password autoComplete="new-password" maxLength={1024} />
      </Form.Item>
      <Button type="primary" htmlType="submit" loading={pending}>
        {translate('Save new password')}
      </Button>
    </Form>
  );
}

export default function PasswordRecovery({ reset = false }: { reset?: boolean }) {
  const location = useLocation();

  return (
    <Card className="page-card" style={{ maxWidth: 560, margin: '40px auto' }}>
      <Typography.Title level={2}>
        {translate(reset ? 'Choose a new password' : 'Reset your password')}
      </Typography.Title>
      {reset ? <ResetPassword /> : <ForgotPassword />}
      <Typography.Paragraph style={{ marginTop: 24 }}>
        <Link to={ROUT_PAGE_NAME.USER_LOGIN} state={location.state} reloadDocument={!getTelegram()}>
          {translate('Back to sign-in')}
        </Link>
      </Typography.Paragraph>
    </Card>
  );
}
