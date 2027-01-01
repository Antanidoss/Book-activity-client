import { Button, Checkbox, Flex, Popconfirm, Switch, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { userApi } from 'api';
import { instanceAxios } from 'api/instanceAxios';
import { getSessionGeneration } from '../../../../session';
import { botUrl, getTelegram } from '../../../../telegram';

const settingsUrl = '/user/telegram/settings';
const options = [
  ['notifications', 'Уведомления о событиях в Book Activity'],
  ['reminders', 'Напоминание о чтении каждый день в 17:00 UTC'],
  ['weekly', 'Статистика чтения по понедельникам в 09:00 UTC'],
] as const;
type Preferences = Record<(typeof options)[number][0], boolean>;
type Settings = Preferences & { linked: boolean; telegramId?: string };

export default function TelegramSettings({
  userName,
  userId,
  disabled,
}: {
  userName: string;
  userId: string;
  disabled?: boolean;
}) {
  const telegram = getTelegram();
  const [settings, setSettings] = useState<Settings>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [access, setAccess] = useState<'unknown' | 'asking' | 'denied' | 'allowed'>('unknown');
  const allowed = access === 'allowed';
  const asking = access === 'asking';
  const [saving, setSaving] = useState(false);
  const busy = disabled || saving || asking;

  useEffect(() => {
    const controller = new AbortController();
    const generation = getSessionGeneration();
    setFailed(false);
    instanceAxios
      .get<Settings>(settingsUrl, { signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted || generation !== getSessionGeneration()) return;
        if (
          typeof data?.linked !== 'boolean' ||
          options.some(([key]) => typeof data[key] !== 'boolean')
        )
          throw new Error();
        setSettings(data);
        if (data.linked && options.some(([key]) => data[key])) setAccess('allowed');
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });

    return () => controller.abort();
  }, [attempt]);

  const requestAccess = () => {
    if (!telegram?.requestWriteAccess) return;
    setAccess('asking');
    try {
      telegram.requestWriteAccess((granted) => setAccess(granted ? 'allowed' : 'denied'));
    } catch {
      // Older clients can expose the method without supporting it.
      setAccess('denied');
    }
  };

  const save = async (action: 'link' | 'unlink' | Preferences) => {
    const generation = getSessionGeneration();
    setSaving(true);
    try {
      if (action === 'unlink') {
        await userApi.unlinkTelegram();

        return;
      }

      if (action === 'link') {
        if (!telegram?.initData) return;
        await instanceAxios.post('/user/telegram/link', { initData: telegram.initData, userId });
      } else {
        await instanceAxios.put(settingsUrl, action);
      }

      if (generation !== getSessionGeneration()) return;
      setSettings({
        telegramId: settings?.telegramId,
        linked: true,
        ...(action === 'link' ? { notifications: false, reminders: false, weekly: false } : action),
      });
    } catch {
      // The interceptor displays localized errors. Keep the last saved choices.
    } finally {
      setSaving(false);
    }
  };

  if (!settings)
    return failed ? (
      <Button onClick={() => setAttempt((n) => n + 1)}>
        Загрузить настройки Telegram повторно
      </Button>
    ) : (
      <Typography.Text type="secondary">Загружаем настройки Telegram…</Typography.Text>
    );

  const { linked, notifications, reminders, weekly } = settings;

  return (
    <section>
      <Flex vertical gap={12}>
        <Typography.Text strong>{linked ? 'Telegram привязан' : 'Telegram'}</Typography.Text>
        {linked && settings.telegramId && <span>ID Telegram — {settings.telegramId}</span>}
        {!linked ? (
          telegram?.initData ? (
            <>
              <span style={{ overflowWrap: 'anywhere' }}>
                Подтвердите привязку Telegram к профилю @{userName} в течение 5 минут после входа.
                Если вы открыли мини-приложение больше 15 минут назад, откройте его заново.
              </span>
              <Button type="primary" disabled={busy} loading={saving} onClick={() => save('link')}>
                Привязать Telegram
              </Button>
            </>
          ) : (
            <>
              <span>
                Для привязки откройте мини-приложение и войдите в свой профиль Book Activity.
              </span>
              <Button
                href={botUrl + '?startapp=settings'}
                target="_blank"
                rel="noopener noreferrer"
              >
                Открыть в Telegram
              </Button>
            </>
          )
        ) : (
          <>
            <span>
              {allowed
                ? 'Выберите, какие сообщения получать от '
                : 'Для личных сообщений запустите бота '}
              <a
                href={botUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(event) => {
                  if (!telegram?.openTelegramLink) return;
                  event.preventDefault();
                  telegram.openTelegramLink(botUrl);
                }}
              >
                @BookActivityBot
              </a>
              {!allowed && telegram?.requestWriteAccess ? ' или разрешите ему писать вам.' : '.'}
            </span>
            {!allowed && (
              <>
                {telegram?.requestWriteAccess && (
                  <Button disabled={busy} loading={asking} onClick={requestAccess}>
                    Разрешить сообщения
                  </Button>
                )}
                {access === 'denied' && (
                  <span role="status">Нет разрешения на сообщения. Запустите бота в чате.</span>
                )}
                <Checkbox disabled={busy} onChange={() => setAccess('allowed')}>
                  Бот уже запущен
                </Checkbox>
              </>
            )}
            {options.map(([key, label]) => (
              <Flex key={key} align="center" justify="space-between" gap={12}>
                <span>{label}</span>
                <Switch
                  aria-label={label}
                  disabled={busy || !allowed}
                  checked={settings[key]}
                  onChange={(checked) => save({ notifications, reminders, weekly, [key]: checked })}
                />
              </Flex>
            ))}
            <Popconfirm
              title="Отвязать Telegram?"
              description="Вы выйдете из Book Activity на всех устройствах."
              okText="Отвязать и выйти"
              cancelText="Отмена"
              onConfirm={() => save('unlink')}
              disabled={busy}
            >
              <Button danger disabled={busy}>
                Отвязать Telegram
              </Button>
            </Popconfirm>
          </>
        )}
      </Flex>
    </section>
  );
}
