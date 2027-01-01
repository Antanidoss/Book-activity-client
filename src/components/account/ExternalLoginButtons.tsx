import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Button, Flex, Popconfirm, Space, Tooltip, Typography } from 'antd';
import LoginProvider from './LoginProvider';
import { translate } from 'app/language';
import { instanceAxios, SERVER_ADDRESS } from 'api/instanceAxios';
import { userApi } from 'api/users';
import { getTelegram, onTelegramResume, TelegramRequest } from '../../telegram';
import { getSessionGeneration, notifyOtherTabs, recheckSession } from '../../session';
import googleIcon from './google-sign-in.png';
import yandexIcon from './yandex-sign-in.svg';
import telegramIcon from 'components/common/telegram.svg';

const icons = { Google: googleIcon, Yandex: yandexIcon, Telegram: telegramIcon };
type SignInProvider = keyof typeof icons;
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
  children?: (telegramLink: React.ReactNode) => React.ReactNode;
  rememberMe?: boolean;
  returnTo?: string;
};

export default function ExternalLoginButtons({
  link = false,
  children,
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
  const [telegramEnabled, setTelegramEnabled] = useState<boolean>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState<SignInProvider>();

  useEffect(() => {
    const controller = new AbortController();
    setLoadFailed(false);
    Promise.all([
      enabledProviders(controller.signal).then((enabled) => {
        if (!Array.isArray(enabled)) throw new Error();
        if (!controller.signal.aborted) setTelegramEnabled(enabled.includes('Telegram'));

        return enabled;
      }),
      link ? instanceAxios.get<unknown>('/user/external/linkable').then(({ data }) => data) : [],
    ])
      .then(([enabled, available]) => {
        if (controller.signal.aborted) return;
        if (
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

  const start = async (provider: SignInProvider) => {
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

  const retry = loadFailed && (
    <Button onClick={() => setAttempt((n) => n + 1)}>{translate('Reload sign-in options')}</Button>
  );
  if (link) {
    const linkButton = (provider: SignInProvider) => (
      <Button
        aria-label={translate(`Link ${provider}`)}
        loading={pending === provider}
        disabled={disabled || !!pending || (provider === 'Telegram' && !telegramEnabled)}
        onClick={() => void start(provider)}
      >
        {translate('Link')}
      </Button>
    );
    const telegramRow = children?.(
      !telegram && (telegramEnabled ?? !loadFailed) ? linkButton('Telegram') : null,
    );
    if (!providers.length && !telegramRow) return retry;

    return (
      <Flex
        vertical
        gap={10}
        role="group"
        aria-label={translate('Sign-in options')}
        style={{ marginTop: 16 }}
      >
        <Typography.Text strong>{translate('Sign-in options')}</Typography.Text>
        {providers.map(({ provider, linked }) => (
          <Flex key={provider} align="center" gap={10} wrap style={{ minHeight: 42 }}>
            <LoginProvider
              name={provider === 'Google' ? 'Google' : 'Яндекс ID'}
              icon={icons[provider]}
              linked={linked}
            />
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
              linkButton(provider)
            )}
          </Flex>
        ))}
        {retry}
        {telegramRow}
      </Flex>
    );
  }

  if (telegram && !request) return null;
  const signInProviders: SignInProvider[] = providers.map(({ provider }) => provider);
  if (!telegram && telegramEnabled) signInProviders.push('Telegram');
  if (!signInProviders.length) return retry;

  return (
    <Space direction="vertical" style={{ marginTop: 16 }}>
      <Typography.Text strong>{translate('Sign in with')}</Typography.Text>
      <Space wrap>
        {signInProviders.map((provider) => {
          const label = translate(`Sign in with ${provider}`);

          return (
            <Tooltip key={provider} title={label} trigger={['hover', 'focus']}>
              <Button
                type="text"
                aria-label={label}
                style={{ width: 40, height: 40, padding: 0, border: 0 }}
                icon={
                  <img
                    src={icons[provider]}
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
