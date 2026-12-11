import React, { useEffect, useState } from 'react';
import { Button, Space, Tooltip, Typography } from 'antd';
import { translate } from 'app/language';
import { instanceAxios, SERVER_ADDRESS } from 'api/instanceAxios';
import googleIcon from './google-sign-in.png';
import yandexIcon from './yandex-sign-in.svg';

type Provider = 'Google' | 'Yandex';

type Props = {
  link?: boolean;
  rememberMe?: boolean;
  returnTo?: string;
};

export default function ExternalLoginButtons({ link = false, rememberMe, returnTo }: Props) {
  const [providers, setProviders] = useState<Provider[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState<Provider>();

  useEffect(() => {
    const controller = new AbortController();
    setLoadFailed(false);
    const load = async () => {
      if (link) {
        const { data } = await instanceAxios.get<unknown>('/user/external/linkable');

        return data;
      }

      const response = await fetch(`${SERVER_ADDRESS}/user/external`, {
        signal: controller.signal,
      });
      if (!response.ok) throw new Error();

      return response.json() as Promise<unknown>;
    };

    load()
      .then((data) => {
        if (!Array.isArray(data)) throw new Error();
        if (!controller.signal.aborted)
          setProviders(data.filter((p) => p === 'Google' || p === 'Yandex'));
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

  return (
    <Space direction="vertical" style={{ marginTop: 16 }}>
      <Typography.Text strong>
        {translate(link ? 'Link an account' : 'Sign in with')}
      </Typography.Text>
      <Space wrap>
        {providers.map((provider) => {
          const label = translate(link ? `Link ${provider}` : `Sign in with ${provider}`);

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
                disabled={!!pending}
                onClick={() => void start(provider)}
              />
            </Tooltip>
          );
        })}
      </Space>
    </Space>
  );
}
