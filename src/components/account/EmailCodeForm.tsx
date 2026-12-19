import { Button, Input, Space } from 'antd';
import { translate } from 'app/language';
import { useEffect, useState } from 'react';

type Props = {
  email?: string;
  sentAt?: number;
  submitLabel: string;
  backLabel: string;
  onBack: () => void;
  onResend: () => Promise<unknown>;
  onConfirm: (code: string) => Promise<unknown>;
};

export default function EmailCodeForm({
  email,
  sentAt,
  submitLabel,
  backLabel,
  onBack,
  onResend,
  onConfirm,
}: Props) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [deadline, setDeadline] = useState(() => (sentAt ?? Date.now()) + 60000);
  const [now, setNow] = useState(() => Date.now());
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  useEffect(() => {
    if (seconds === 0) return;
    const timer = window.setTimeout(() => setNow(Date.now()), 1000);

    return () => window.clearTimeout(timer);
  }, [now, seconds]);

  const confirm = async () => {
    if (busy || !/^[0-9]{6}$/.test(code)) return;
    setBusy(true);
    try {
      await onConfirm(code);
    } catch {
      // The API interceptor displays localized errors. Keep the form open.
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void confirm();
      }}
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <div role="status" style={{ overflowWrap: 'anywhere' }}>
          {email ? (
            <>
              {translate('Code sent to')} <strong>{email}</strong>.
            </>
          ) : (
            translate('Code sent to your Yandex ID email.')
          )}
          <br />
          {translate('Enter the six-digit code within 10 minutes.')}
        </div>
        <label>
          {translate('Verification code')}
          <Input
            autoFocus
            size="large"
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            maxLength={6}
            disabled={busy}
            onChange={(event) => setCode(event.target.value.replace(/[^0-9]/g, ''))}
          />
        </label>
        <Button type="primary" htmlType="submit" loading={busy} disabled={code.length !== 6} block>
          {translate(submitLabel)}
        </Button>
        <Space wrap>
          <Button
            htmlType="button"
            disabled={busy || seconds > 0}
            onClick={async () => {
              setBusy(true);
              try {
                await onResend();
                setCode('');
                setNow(Date.now());
                setDeadline(Date.now() + 60000);
              } catch {
                // The API interceptor displays localized errors.
              } finally {
                setBusy(false);
              }
            }}
          >
            {translate('Resend code')}
            {seconds > 0 && ' (' + seconds + ')'}
          </Button>
          <Button htmlType="button" type="link" disabled={busy} onClick={onBack}>
            {translate(backLabel)}
          </Button>
        </Space>
      </Space>
    </form>
  );
}
