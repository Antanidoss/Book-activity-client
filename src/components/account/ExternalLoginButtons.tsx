import React, { useEffect, useState } from 'react';
import { Button, Space } from 'antd';
import { translate } from 'app/language';
import { instanceAxios, SERVER_ADDRESS } from 'api/instanceAxios';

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
    fetch(`${SERVER_ADDRESS}/user/external`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data: unknown = await response.json();
        if (!Array.isArray(data)) throw new Error();
        if (!controller.signal.aborted)
          setProviders(data.filter((p) => p === 'Google' || p === 'Yandex'));
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });

    return () => controller.abort();
  }, [attempt]);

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
    <Space wrap style={{ marginTop: 16 }}>
      {providers.map((provider) => (
        <Button
          key={provider}
          loading={pending === provider}
          disabled={!!pending}
          onClick={() => void start(provider)}
        >
          {translate(link ? `Link ${provider}` : `Sign in with ${provider}`)}
        </Button>
      ))}
    </Space>
  );
}
