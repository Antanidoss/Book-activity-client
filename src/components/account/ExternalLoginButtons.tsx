import { useEffect, useState } from 'react';
import { Button, Flex, Space, Tooltip, Typography } from 'antd';
import { CheckCircleFilled } from '@ant-design/icons';
import { translate } from 'app/language';
import { instanceAxios, SERVER_ADDRESS } from 'api/instanceAxios';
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
  link?: boolean;
  rememberMe?: boolean;
  returnTo?: string;
};

export default function ExternalLoginButtons({
  link = false,
  rememberMe,
  returnTo,
  disabled,
}: Props) {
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

  const start = async (provider: Provider) => {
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
            <span style={{ flex: 1 }}>{provider === 'Google' ? 'Google' : 'Яндекс ID'}</span>
            {linked ? (
              <Flex align="center" gap={6}>
                <Typography.Text type="success">
                  <CheckCircleFilled aria-hidden />
                </Typography.Text>
                {translate('Linked')}
              </Flex>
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
                disabled={disabled || !!pending}
                onClick={() => void start(provider)}
              />
            </Tooltip>
          );
        })}
      </Space>
    </Space>
  );
}
