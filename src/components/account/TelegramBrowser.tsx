import { Button, Card, Typography } from 'antd';
import { useEffect, useRef, useState } from 'react';
import { instanceAxios } from 'api/instanceAxios';
import { botUrl, telegramPath } from '../../telegram';
import TelegramConfirmation from './TelegramConfirmation';

type Preview = { userName: string; telegram: string; start?: string };
const path = '/user/telegram/browser';

export default function TelegramBrowser() {
  const started = useRef(false);
  const [preview, setPreview] = useState<Preview>();
  const [nonce] = useState(() => new URLSearchParams(location.search).get('confirm'));
  const [status, setStatus] = useState<'loading' | 'failed' | 'unknown' | 'done' | 'cancelled'>(
    'loading',
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(location.hash.slice(1));
    const provider = params.get('provider');
    const request = params.get('request');
    const error = new URLSearchParams(location.search).get('errorCode');
    history.replaceState(history.state, '', location.pathname);

    const start = async () => {
      if (window.self !== window.top) {
        setStatus('failed');

        return;
      }

      if (nonce) {
        const { data } = await instanceAxios.post<Preview>(path, { nonce });
        if (!data.userName || !data.telegram) throw new Error();
        setPreview(data);

        return;
      }

      if (!request || (provider !== 'Google' && provider !== 'Yandex')) {
        setStatus(error === '1004' ? 'unknown' : 'failed');

        return;
      }

      const { data } = await instanceAxios.post<{ url: string }>(
        `/user/external/${provider}/telegram`,
        new URLSearchParams({ request }),
      );
      window.location.replace(data.url);
    };

    void start().catch(() => setStatus('failed'));
  }, [nonce]);

  if (preview && status === 'loading')
    return (
      <TelegramConfirmation
        {...preview}
        onCancel={() => setStatus('cancelled')}
        onConfirm={async () => {
          await instanceAxios.post(path, { nonce, confirm: true });
          setStatus('done');
        }}
      />
    );

  const start = preview?.start;
  const url = botUrl + '?startapp' + (start && telegramPath(start) ? '=' + start : '');
  const messages = {
    loading: 'Проверяем способ входа…',
    failed: 'Не удалось подтвердить вход. Откройте мини-приложение заново.',
    unknown:
      'Этот способ входа не привязан к профилю Book Activity. Войдите привычным способом или зарегистрируйтесь в мини-приложении.',
    done: 'Аккаунты связаны. Вернитесь в Telegram, чтобы открыть свои книги.',
    cancelled: 'Привязка отменена.',
  };

  return (
    <Card className="page-card" style={{ maxWidth: 520, margin: '32px auto' }}>
      <Typography.Title level={2}>Book Activity</Typography.Title>
      <p role="status">{messages[status]}</p>
      {status !== 'loading' && (
        <Button type="primary" href={url}>
          Вернуться в Telegram
        </Button>
      )}
    </Card>
  );
}
