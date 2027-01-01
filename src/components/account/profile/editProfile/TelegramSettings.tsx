import { DownOutlined, ExportOutlined, UpOutlined } from '@ant-design/icons';
import { Button, Flex, Popconfirm, Switch, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { userApi } from 'api';
import { instanceAxios } from 'api/instanceAxios';
import { getSessionGeneration } from '../../../../session';
import { botUrl, getTelegram } from '../../../../telegram';
import telegramIcon from 'components/common/telegram.svg';
import styles from './EditProfile.module.css';

const settingsUrl = '/user/telegram/settings';
const options = [
  ['notifications', 'Уведомления о событиях', 'Лайки, комментарии и ответы'],
  ['reminders', 'Напоминание о чтении', 'Каждый день в 17:00 UTC'],
  ['weekly', 'Статистика чтения', 'По понедельникам в 09:00 UTC'],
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
  const [expanded, setExpanded] = useState(false);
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
      if (action === 'link') setExpanded(true);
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
  const icon = <img src={telegramIcon} width={32} height={32} alt="" />;

  if (!linked)
    return (
      <section>
        {telegram ? (
          <Flex vertical gap={10}>
            <Flex align="center" gap={10}>
              {icon}
              <strong>Привязать Telegram к @{userName}?</strong>
            </Flex>
            <Typography.Text type="secondary">
              Подтвердите привязку в течение 5 минут после входа. Если прошло больше 15 минут с
              открытия мини-приложения, откройте его заново.
            </Typography.Text>
            <Button type="primary" disabled={busy} loading={saving} onClick={() => save('link')}>
              Привязать Telegram
            </Button>
          </Flex>
        ) : (
          <Button
            type="text"
            block
            className={styles.telegram}
            href={botUrl + '?startapp=settings'}
            target="_blank"
            rel="noopener noreferrer"
          >
            {icon}
            <span>
              <strong>Открыть в Telegram</strong>
              <span className={styles.hint}>Войдите в мини-приложение для привязки аккаунта</span>
            </span>
            <ExportOutlined aria-hidden />
          </Button>
        )}
      </section>
    );

  const count = options.filter(([key]) => settings[key]).length;
  const bot = (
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
  );

  return (
    <section>
      <Button
        type="text"
        block
        className={styles.telegram}
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        {icon}
        <span>
          <strong>Telegram привязан</strong>
          <span className={styles.hint}>
            {count ? `Уведомления · ${count} из ${options.length}` : 'Уведомления выключены'}
          </span>
        </span>
        {expanded ? <UpOutlined aria-hidden /> : <DownOutlined aria-hidden />}
      </Button>
      {expanded && (
        <Flex vertical gap={8} className={styles.preferences}>
          {allowed ? (
            <>
              <span>Сообщения от {bot}</span>
              {options.map(([key, label, schedule]) => (
                <label key={key} className={styles.option}>
                  <span>
                    {label}
                    <span className={styles.hint}>{schedule}</span>
                  </span>
                  <Switch
                    disabled={busy}
                    checked={settings[key]}
                    onChange={(checked) =>
                      save({ notifications, reminders, weekly, [key]: checked })
                    }
                  />
                </label>
              ))}
            </>
          ) : (
            <>
              <span role={access === 'denied' ? 'status' : undefined}>
                {access === 'denied'
                  ? 'Нет разрешения на сообщения. Запустите бота '
                  : telegram?.requestWriteAccess
                    ? 'Разрешите сообщения от '
                    : 'Запустите бота '}
                {bot}, чтобы выбрать уведомления, напоминания о чтении и статистику за неделю.
              </span>
              {telegram?.requestWriteAccess && (
                <Button type="primary" disabled={busy} loading={asking} onClick={requestAccess}>
                  Разрешить сообщения
                </Button>
              )}
              <Button type="link" disabled={busy} onClick={() => setAccess('allowed')}>
                Бот уже запущен
              </Button>
            </>
          )}
          <Flex align="center" justify="space-between" wrap className={styles.disconnect}>
            {settings.telegramId && <span className={styles.hint}>ID {settings.telegramId}</span>}
            <Popconfirm
              title="Отвязать Telegram?"
              description="Вы выйдете из Book Activity на всех устройствах."
              okText="Отвязать и выйти"
              cancelText="Отмена"
              onConfirm={() => save('unlink')}
              disabled={busy}
            >
              <Button type="text" aria-label="Отвязать Telegram" danger disabled={busy}>
                Отвязать
              </Button>
            </Popconfirm>
          </Flex>
        </Flex>
      )}
    </section>
  );
}
