import { ThemeButton } from 'app/appearance';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Button, Card, Checkbox, Form, Input, Spin, Typography } from 'antd';
import { userApi } from 'api';
import { ROLE_NAME } from 'common';
import { store } from 'store/redux-store';
import { clearCurrentUser, setCurrentUser } from 'store';
import { SESSION_CHANGED, SESSION_ENDED, SESSION_RECHECK } from '../session';
import './AdminApp.css';

const Administration = lazy(() => import('components/administration'));

type Session = 'loading' | 'signedOut' | 'admin' | 'denied' | 'error';

export default function AdminApp() {
  const [session, setSession] = useState<Session>('loading');
  const [busy, setBusy] = useState(false);
  const [sessionVersion, setSessionVersion] = useState(0);
  const sessionEpoch = useRef(0);

  useEffect(() => {
    let active = true;
    const epoch = sessionEpoch.current;
    userApi
      .getCurrentUser()
      .then((response) => {
        if (!active || epoch !== sessionEpoch.current) return;
        if (!response.success || !response.result) return setSession('signedOut');
        if (!response.result.roles?.includes(ROLE_NAME.ADMIN)) return setSession('denied');
        store.dispatch(setCurrentUser(response.result));
        setSession('admin');
      })
      .catch((error) => {
        if (active && epoch === sessionEpoch.current)
          setSession(error.response?.status === 401 ? 'signedOut' : 'error');
      });

    return () => {
      active = false;
    };
  }, [sessionVersion]);

  useEffect(() => {
    const ended = () => {
      sessionEpoch.current += 1;
      store.dispatch(clearCurrentUser());
      setSession('signedOut');
    };

    const recheck = () => {
      sessionEpoch.current += 1;
      store.dispatch(clearCurrentUser());
      setSession('loading');
      setSessionVersion((version) => version + 1);
    };

    const storage = (event: StorageEvent) => {
      if (event.key === SESSION_CHANGED) recheck();
    };

    window.addEventListener(SESSION_ENDED, ended);
    window.addEventListener(SESSION_RECHECK, recheck);
    window.addEventListener('storage', storage);

    return () => {
      window.removeEventListener(SESSION_ENDED, ended);
      window.removeEventListener(SESSION_RECHECK, recheck);
      window.removeEventListener('storage', storage);
    };
  }, []);

  const logout = async () => {
    setBusy(true);
    try {
      if (await userApi.logout()) {
        store.dispatch(clearCurrentUser());
        setSession('signedOut');
      }
    } catch {
      // The API interceptor displays the error.
    } finally {
      setBusy(false);
    }
  };

  const login = async (values: { email: string; password: string; rememberMe: boolean }) => {
    setBusy(true);
    try {
      const response = await userApi.auth(values.email, values.password, values.rememberMe);
      if (!response.success || !response.result) return;
      const result = response.result;
      if (!result.roles?.includes(ROLE_NAME.ADMIN)) return setSession('denied');
      store.dispatch(
        setCurrentUser({
          id: result.userId,
          userName: result.userName,
          avatarImage: result.avatarImage,
          roles: result.roles,
        }),
      );
      setSession('admin');
    } catch {
      // The API interceptor displays the error.
    } finally {
      setBusy(false);
    }
  };

  return (
    <main style={{ maxWidth: 1280, margin: '0 auto', padding: 24 }}>
      <header className="admin-header">
        <Typography.Title level={1}>Book Activity — Администрирование</Typography.Title>
        <ThemeButton />
      </header>
      {session === 'loading' && <Spin />}
      {session === 'error' && <p role="alert">{'Не удалось проверить вход. Обновите страницу.'}</p>}
      {session === 'denied' && (
        <Card>
          <p role="alert">{'Доступ только для администраторов.'}</p>
          <Button loading={busy} onClick={() => void logout()}>
            {'Выйти'}
          </Button>
        </Card>
      )}
      {session === 'signedOut' && (
        <Card style={{ maxWidth: 480, margin: '0 auto' }}>
          <Typography.Title level={2} className="admin-login-title">
            {'Вход для администратора'}
          </Typography.Title>
          <Form
            layout="vertical"
            initialValues={{ rememberMe: true }}
            onFinish={(values) => void login(values)}
          >
            <Form.Item name="email" label="Электронная почта" rules={[{ required: true }]}>
              <Input type="email" autoComplete="username" />
            </Form.Item>
            <Form.Item name="password" label={'Пароль'} rules={[{ required: true }]}>
              <Input.Password autoComplete="current-password" />
            </Form.Item>
            <Form.Item name="rememberMe" valuePropName="checked">
              <Checkbox>{'Запомнить меня'}</Checkbox>
            </Form.Item>
            <Button htmlType="submit" type="primary" loading={busy}>
              {'Войти'}
            </Button>
          </Form>
        </Card>
      )}
      {session === 'admin' && (
        <>
          <Button style={{ marginBottom: 24 }} loading={busy} onClick={() => void logout()}>
            {'Выйти'}
          </Button>
          <Suspense fallback={<Spin />}>
            <Administration />
          </Suspense>
        </>
      )}
    </main>
  );
}
