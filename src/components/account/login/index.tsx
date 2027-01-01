import { translate } from 'app/language';
import { Form, Input, Checkbox, Button, Card, Flex, Typography } from 'antd';
import React, { useCallback, useContext, useEffect, useState } from 'react';
import { SessionPending } from 'app/sessionPending';
import { getTelegram, TelegramChecking } from '../../../telegram';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'antd/es/form/Form';
import { ROUT_PAGE_NAME } from 'common';
import { localReturnTo } from '../localReturnTo';
import { useSignIn } from '../useSignIn';
import { userSelectors, useAppSelector } from 'store';
import { userApi } from 'api';
import EmailCodeForm from '../EmailCodeForm';
import ExternalLoginButtons from '../ExternalLoginButtons';
import { notifyOtherTabs, recheckSession } from '../../../session';
import { apiErrorKey } from 'api/instanceAxios';
import { LOGIN_FIELD_NAMES } from './constants';

const { Paragraph, Title } = Typography;

const Login: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const externalSuccess = params.get('external') === 'success';
  const signup = getTelegram() ? null : params.get('telegramSignup');
  const invalidSignup = signup !== null && !/^[a-f0-9]{32}$/i.test(signup);
  const errorCode = invalidSignup ? '1003' : params.get('errorCode');
  const target = params.get('returnTo') ?? location.state?.returnTo;
  const returnTo = localReturnTo(target);
  const [rememberMe, setRememberMe] = useState(true);

  const [codeSent, setCodeSent] = useState(false);
  const [form] = useForm();

  const signIn = useSignIn();
  const checking = useContext(SessionPending);
  const setBusy = useContext(TelegramChecking);

  const [loading, setLoading] = useState(false);
  const [checkingTelegram, setCheckingTelegram] = useState(false);
  const onChecking = useCallback(
    (busy: boolean) => {
      setCheckingTelegram(busy);
      setBusy?.(busy);
    },
    [setBusy],
  );

  const isAuthenticated = useAppSelector(userSelectors.isAuthenticated);

  useEffect(() => {
    if (isAuthenticated) {
      if (externalSuccess) notifyOtherTabs();
      void navigate(returnTo, { replace: true });
    }
  }, [externalSuccess, isAuthenticated, navigate, returnTo]);

  const back = () => {
    setCodeSent(false);
    navigate(ROUT_PAGE_NAME.USER_LOGIN, { replace: true, state: { returnTo } });
  };

  if (signup && !errorCode && !externalSuccess && !isAuthenticated) {
    const create = async () => {
      setLoading(true);
      try {
        await userApi.registerTelegram(signup);
        notifyOtherTabs();
        recheckSession();
      } catch {
        back();
      } finally {
        setLoading(false);
      }
    };

    return (
      <Card className="page-card" style={{ maxWidth: 560, margin: '40px auto' }}>
        <Title level={2}>У вас уже есть аккаунт Book Activity?</Title>
        <Paragraph>
          Если у вас уже есть аккаунт, войдите привычным способом и привяжите Telegram в разделе
          «Настройки» → «Аккаунт». Новый аккаунт можно создать без почты и пароля.
        </Paragraph>
        <Flex vertical gap={12}>
          <Button type="primary" disabled={loading} onClick={back}>
            Да, войти в свой аккаунт
          </Button>
          <Button disabled={checking} loading={loading} onClick={create}>
            Нет, создать через Telegram
          </Button>
        </Flex>
      </Card>
    );
  }

  if (errorCode === '1014' && !isAuthenticated) {
    return (
      <Card className="page-card" style={{ maxWidth: 560, margin: '40px auto' }}>
        <Title level={2}>{translate('Confirm your Yandex email')}</Title>
        {codeSent ? (
          <EmailCodeForm
            submitLabel="Create account"
            backLabel="Back to sign-in"
            onBack={back}
            onResend={() => userApi.verifyYandexEmail()}
            onConfirm={async (code) => {
              await userApi.verifyYandexEmail(code);
              notifyOtherTabs();
              recheckSession();
            }}
          />
        ) : (
          <>
            <Paragraph>
              {translate('We will send a code to the email provided by Yandex ID.')}
            </Paragraph>
            <Button
              type="primary"
              block
              loading={loading}
              disabled={checking}
              onClick={async () => {
                setLoading(true);
                try {
                  await userApi.verifyYandexEmail();
                  setCodeSent(true);
                } catch {
                  // The API interceptor displays localized errors.
                } finally {
                  setLoading(false);
                }
              }}
            >
              {translate('Send code')}
            </Button>
            <Button type="link" onClick={back}>
              {translate('Back to sign-in')}
            </Button>
          </>
        )}
      </Card>
    );
  }

  type LoginDataType = {
    email: string;
    password: string;
    rememberMe: boolean;
  };

  const onFinish = (values: LoginDataType) => {
    if (checking || checkingTelegram || loading) return;
    setLoading(true);
    setBusy?.(true);

    signIn(values.email, values.password, values.rememberMe, location.state?.registered)
      .then((success) => {
        if (success) return;

        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      })
      .finally(() => setBusy?.(false));
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0' }}>
      <Card className="page-card" style={{ width: '100%', maxWidth: 560 }}>
        <Title level={2} style={{ marginTop: 0, marginBottom: 8 }}>
          {translate('Welcome back')}
        </Title>
        <Paragraph style={{ marginBottom: 28 }}>
          {location.state?.registered
            ? translate('Account created. Sign in to continue.')
            : translate(
                'Sign in to keep your shelves, notes, subscriptions, and reading statistics in sync.',
              )}
        </Paragraph>

        {(errorCode || (externalSuccess && !checking && !isAuthenticated)) && (
          <Paragraph role="alert">
            {translate(apiErrorKey({ errorCode: Number(errorCode ?? 1003) }))}
          </Paragraph>
        )}
        <Form
          initialValues={{ [LOGIN_FIELD_NAMES.REMEMBER_ME]: true }}
          layout="vertical"
          onFinish={onFinish}
          form={form}
        >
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
            rules={[{ required: true, message: translate('Please input your password!') }]}
          >
            <Input.Password size="large" />
          </Form.Item>

          <Form.Item>
            {!checkingTelegram && !loading && (
              <Link to={ROUT_PAGE_NAME.FORGOT_PASSWORD} state={{ returnTo }}>
                {translate('Forgot your password?')}
              </Link>
            )}
          </Form.Item>

          <Form.Item
            name={LOGIN_FIELD_NAMES.REMEMBER_ME}
            valuePropName="checked"
            style={{ marginBottom: 18 }}
          >
            <Checkbox onChange={(event) => setRememberMe(event.target.checked)}>
              {translate('Remember me')}
            </Checkbox>
          </Form.Item>

          <Form.Item style={{ marginBottom: 12 }}>
            <Button
              type="primary"
              htmlType="submit"
              shape="round"
              disabled={checking || checkingTelegram}
              loading={loading}
              block
              size="large"
            >
              {translate('Login')}
            </Button>
          </Form.Item>

          <Form.Item style={{ textAlign: 'center', marginBottom: 0 }}>
            {getTelegram() ? (
              <Button
                type="link"
                disabled={checkingTelegram || loading}
                onClick={() => navigate(returnTo, { replace: true })}
              >
                Вернуться к выбору аккаунта
              </Button>
            ) : (
              <Link to={ROUT_PAGE_NAME.USER_REGISTRATION} state={{ returnTo }}>
                {translate('Create an account')}
              </Link>
            )}
          </Form.Item>
        </Form>
        <ExternalLoginButtons
          disabled={checking || loading}
          onChecking={onChecking}
          rememberMe={rememberMe}
          returnTo={returnTo}
        />
      </Card>
    </div>
  );
};

export default Login;
