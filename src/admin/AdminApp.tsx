import { ThemeButton } from 'app/appearance';
import React, { useEffect, useRef, useState } from 'react';
import { Button, Card, Checkbox, Form, Input, Select, Spin, Typography } from 'antd';
import { userApi } from 'api';
import { ROLE_NAME } from 'common';
import { store } from 'store/redux-store';
import { clearCurrentUser, setCurrentUser } from 'store';
import Administration from 'components/administration';
import { useLanguage } from 'app/language';
import { SESSION_CHANGED, SESSION_ENDED, SESSION_RECHECK } from '../session';

type Session = 'loading' | 'signedOut' | 'admin' | 'denied' | 'error';

export default function AdminApp() {
  const [session, setSession] = useState<Session>('loading');
  const [busy, setBusy] = useState(false);
  const [sessionVersion, setSessionVersion] = useState(0);
  const sessionEpoch = useRef(0);
  const { language, setLanguage } = useLanguage();
  const ru = language === 'ru';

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
    <main style={{ maxWidth: 1100, margin: '0 auto', padding: 24 }}>
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
        }}
      >
        <Typography.Title level={1}>
          Book Activity — {ru ? 'Администрирование' : 'Administration'}
        </Typography.Title>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ThemeButton />
          <Select
            aria-label={ru ? 'Язык' : 'Language'}
            value={language}
            onChange={setLanguage}
            options={[
              { value: 'ru', label: 'Русский' },
              { value: 'en', label: 'English' },
            ]}
          />
        </div>
      </header>
      {session === 'loading' && <Spin />}
      {session === 'error' && (
        <p role="alert">
          {ru
            ? 'Не удалось проверить вход. Обновите страницу.'
            : 'Could not check your session. Reload the page.'}
        </p>
      )}
      {session === 'denied' && (
        <Card>
          <p role="alert">
            {ru ? 'Доступ только для администраторов.' : 'Administrator account required.'}
          </p>
          <Button loading={busy} onClick={() => void logout()}>
            {ru ? 'Выйти' : 'Sign out'}
          </Button>
        </Card>
      )}
      {session === 'signedOut' && (
        <Card style={{ maxWidth: 480, margin: '0 auto' }}>
          <Typography.Title level={2}>
            {ru ? 'Вход для администратора' : 'Administrator sign in'}
          </Typography.Title>
          <Form
            layout="vertical"
            initialValues={{ rememberMe: true }}
            onFinish={(values) => void login(values)}
          >
            <Form.Item name="email" label="Email" rules={[{ required: true }]}>
              <Input type="email" autoComplete="username" />
            </Form.Item>
            <Form.Item
              name="password"
              label={ru ? 'Пароль' : 'Password'}
              rules={[{ required: true }]}
            >
              <Input.Password autoComplete="current-password" />
            </Form.Item>
            <Form.Item name="rememberMe" valuePropName="checked">
              <Checkbox>{ru ? 'Запомнить меня' : 'Remember me'}</Checkbox>
            </Form.Item>
            <Button htmlType="submit" type="primary" loading={busy}>
              {ru ? 'Войти' : 'Sign in'}
            </Button>
          </Form>
        </Card>
      )}
      {session === 'admin' && (
        <>
          <Button style={{ marginBottom: 24 }} loading={busy} onClick={() => void logout()}>
            {ru ? 'Выйти' : 'Sign out'}
          </Button>
          <Administration />
        </>
      )}
    </main>
  );
}
