import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Button, Flex, Popconfirm, Space, Tooltip, Typography } from 'antd';
import { CheckCircleFilled } from '@ant-design/icons';
import { translate } from 'app/language';
import { instanceAxios, SERVER_ADDRESS } from 'api/instanceAxios';
import { userApi } from 'api/users';
import { getTelegram, onTelegramResume, TelegramRequest } from '../../telegram';
import { getSessionGeneration, notifyOtherTabs, recheckSession } from '../../session';
import googleIcon from './google-sign-in.png';
import yandexIcon from './yandex-sign-in.svg';

type Provider = 'Google' | 'Yandex';

async function enabledProviders(signal: AbortSignal): Promise<unknown> {
  const response = await fetch(`${SERVER_ADDRESS}/user/external`, { signal });
  if (!response.ok) throw new Error();

  return response.json();
}

type Props = {
  disabled?: boolean;
  onChecking?: (checking: boolean) => void;
  link?: boolean;
  rememberMe?: boolean;
  returnTo?: string;
};

export default function ExternalLoginButtons({
  link = false,
  rememberMe,
  returnTo,
  disabled,
  onChecking,
}: Props) {
  const request = useContext(TelegramRequest);
  const telegram = getTelegram();
  const [browser, setBrowser] = useState<'opened' | 'incomplete'>();
  const [waiting, setWaiting] = useState(false);
  const subscription = useRef<ReturnType<typeof onTelegramResume>>();
  const [providers, setProviders] = useState<{ provider: Provider; linked: boolean }[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState<Provider>();

  useEffect(() => {
    const controller = new AbortController();
    setLoadFailed(false);
    Promise.all([
      enabledProviders(controller.signal),
      link ? instanceAxios.get<unknown>('/user/external/linkable').then(({ data }) => data) : [],
    ])
      .then(([enabled, available]) => {
        if (controller.signal.aborted) return;
        if (
          !Array.isArray(enabled) ||
          !Array.isArray(available) ||
          !available.every((p) => typeof p === 'string' && enabled.includes(p))
        )
          throw new Error();
        setProviders(
          enabled
            .filter((p): p is Provider => p === 'Google' || p === 'Yandex')
            .map((provider) => ({ provider, linked: link && !available.includes(provider) })),
        );
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });

    return () => controller.abort();
  }, [attempt, link]);

  const resume = useCallback(async () => {
    if (!telegram || disabled) return;
    const generation = getSessionGeneration();
    setWaiting(true);
    onChecking?.(true);
    try {
      const result = await userApi.loginTelegram(telegram.initData);
      // The browser applies Set-Cookie even if another session action finished first.
      if (result.linked || generation !== getSessionGeneration()) {
        subscription.current?.dispose();
        notifyOtherTabs();
        recheckSession();
      } else {
        setBrowser('incomplete');
      }
    } catch {
      // The API interceptor displays the failure.
    } finally {
      setWaiting(false);
      onChecking?.(false);
    }
  }, [disabled, onChecking, telegram]);

  const browserOpened = !!browser;
  useEffect(() => {
    if (!browserOpened || !telegram || disabled) return;

    subscription.current = onTelegramResume(telegram, resume);

    return subscription.current.dispose;
  }, [browserOpened, disabled, resume, telegram]);

  const unlink = async (provider: Provider) => {
    setPending(provider);
    try {
      await userApi.unlinkExternal(provider);
    } catch {
      setPending(undefined);
    }
  };

  const start = async (provider: Provider) => {
    if (!link && telegram && request) {
      const url = new URL('/telegram', location.origin);
      url.hash = new URLSearchParams({ provider, request }).toString();
      if (telegram.openLink) telegram.openLink(url.href);
      else window.open(url.href, '_blank', 'noopener,noreferrer');
      setBrowser('opened');

      return;
    }

    setPending(provider);
    const values = new URLSearchParams();
    if (!link) {
      values.set('rememberMe', String(!!rememberMe));
      if (returnTo) values.set('returnTo', returnTo);
    }

    try {
      const { data } = await instanceAxios.post<{ url: string }>(
        `/user/external/${provider}/${link ? 'link' : 'login'}`,
        values,
      );
      window.location.assign(data.url);
    } catch {
      setPending(undefined);
    }
  };

  if (loadFailed)
    return (
      <Button onClick={() => setAttempt((n) => n + 1)}>
        {translate('Reload sign-in options')}
      </Button>
    );
  if (!providers.length) return null;

  if (!link && telegram && !request) return null;

  if (link)
    return (
      <Flex vertical gap={10} style={{ marginTop: 16 }}>
        <Typography.Text strong>{translate('Sign-in options')}</Typography.Text>
        {providers.map(({ provider, linked }) => (
          <Flex key={provider} align="center" gap={10} wrap style={{ minHeight: 42 }}>
            <img
              src={provider === 'Google' ? googleIcon : yandexIcon}
              alt=""
              width={32}
              height={32}
            />
            <div style={{ flex: 1 }}>
              <span>{provider === 'Google' ? 'Google' : 'Яндекс ID'}</span>
              {linked && (
                <div style={{ color: 'var(--muted)', fontSize: 13 }}>
                  <Typography.Text type="success">
                    <CheckCircleFilled aria-hidden />
                  </Typography.Text>{' '}
                  <span>{translate('Linked')}</span>
                </div>
              )}
            </div>
            {linked ? (
              <Popconfirm
                title={`Отвязать ${provider === 'Google' ? 'Google' : 'Яндекс ID'}?`}
                description="Вы выйдете из Book Activity на всех устройствах."
                okText="Отвязать и выйти"
                cancelText="Отмена"
                disabled={!!pending}
                onConfirm={() => unlink(provider)}
              >
                <Button
                  type="text"
                  danger
                  disabled={!!pending}
                  loading={pending === provider}
                  aria-label={`Отвязать ${provider === 'Google' ? 'Google' : 'Яндекс ID'}`}
                >
                  Отвязать
                </Button>
              </Popconfirm>
            ) : (
              <Button
                aria-label={translate(`Link ${provider}`)}
                loading={pending === provider}
                disabled={!!pending}
                onClick={() => void start(provider)}
              >
                {translate('Link')}
              </Button>
            )}
          </Flex>
        ))}
      </Flex>
    );

  return (
    <Space direction="vertical" style={{ marginTop: 16 }}>
      <Typography.Text strong>{translate('Sign in with')}</Typography.Text>
      <Space wrap>
        {providers.map(({ provider }) => {
          const label = translate(`Sign in with ${provider}`);

          return (
            <Tooltip key={provider} title={label} trigger={['hover', 'focus']}>
              <Button
                type="text"
                aria-label={label}
                style={{ width: 40, height: 40, padding: 0, border: 0 }}
                icon={
                  <img
                    src={provider === 'Google' ? googleIcon : yandexIcon}
                    alt=""
                    style={{ display: 'block' }}
                    width={40}
                    height={40}
                  />
                }
                loading={pending === provider}
                disabled={disabled || !!pending || waiting}
                onClick={() => void start(provider)}
              />
            </Tooltip>
          );
        })}
      </Space>
      {browser === 'incomplete' && (
        <span role="alert">
          Привязка не найдена. Завершите вход в браузере и повторите проверку.
        </span>
      )}
      {browser && (
        <>
          {browser === 'opened' && (
            <span role="status">Завершите вход и подтвердите привязку в браузере.</span>
          )}
          <Button onClick={() => subscription.current?.run()} disabled={disabled} loading={waiting}>
            Я подтвердил привязку
          </Button>
        </>
      )}
    </Space>
  );
}
