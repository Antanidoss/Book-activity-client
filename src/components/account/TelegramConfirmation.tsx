import { Button, Card, Flex, Typography } from 'antd';
import { useState } from 'react';

type Props = {
  userName: string;
  telegram: string;
  onConfirm: () => Promise<void>;
  onCancel: () => void;
};

export default function TelegramConfirmation({ userName, telegram, onConfirm, onCancel }: Props) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      className="page-card"
      style={{ maxWidth: 520, margin: '32px auto', overflowWrap: 'anywhere' }}
    >
      <Typography.Title level={2}>Связать аккаунт с Telegram?</Typography.Title>
      <p>
        Book Activity — <strong>@{userName}</strong>
      </p>
      <p>
        Telegram — <strong>{telegram}</strong>
      </p>
      <p>
        Этот аккаунт Telegram получит доступ к вашим книгам и личным заметкам. При следующем запуске
        вход будет автоматическим.
      </p>
      <p>Подтверждайте привязку только для своего аккаунта Telegram.</p>
      {failed && (
        <p role="alert">
          Не удалось связать аккаунты. Проверьте привязки в настройках или откройте мини-приложение
          заново.
        </p>
      )}
      <Flex vertical gap={8}>
        <Button type="primary" size="large" loading={busy} onClick={confirm}>
          Связать аккаунты
        </Button>
        <Button disabled={busy} onClick={onCancel}>
          Отмена
        </Button>
      </Flex>
    </Card>
  );
}
