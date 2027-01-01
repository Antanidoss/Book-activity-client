import { Button, Flex, Form, Input, Space, Typography, message } from 'antd';
import { useState } from 'react';
import { userApi } from 'api';
import { translate } from 'app/language';
import { getSessionGeneration } from '../../../../session';
import EmailCodeForm from '../../EmailCodeForm';

type Details = { email: string; password?: string };

export default function ChangeEmail({
  email,
  hasPassword,
}: {
  email: string;
  hasPassword: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [sending, setSending] = useState(false);
  const [pending, setPending] = useState<Details>();

  const send = async (values: Details) => {
    const generation = getSessionGeneration();
    setSending(true);
    try {
      await userApi.requestEmailChange(values.email.trim(), values.password);
      if (generation === getSessionGeneration())
        setPending({ ...values, email: values.email.trim() });
    } catch {
      // The API interceptor displays localized errors.
    } finally {
      setSending(false);
    }
  };

  return (
    <section>
      <Flex align="center" gap={8}>
        <div style={{ flex: 1, overflowWrap: 'anywhere' }}>
          <Typography.Text strong>{translate('Email')}</Typography.Text>
          <div>{email}</div>
        </div>
        {!editing && (
          <Button
            type="link"
            aria-label={translate('Change email')}
            onClick={() => setEditing(true)}
          >
            {translate('Edit')}
          </Button>
        )}
      </Flex>
      {editing && (
        <Typography.Paragraph style={{ marginTop: 16 }}>
          {translate('Changing your email will sign you out on all devices.')}
        </Typography.Paragraph>
      )}
      {editing && !pending && (
        <Form layout="vertical" name="changeEmail" disabled={sending} onFinish={send}>
          <Form.Item
            label={translate('New email')}
            name="email"
            rules={[
              { required: true, type: 'email', message: translate('Enter a valid email address.') },
            ]}
          >
            <Input type="email" autoComplete="email" />
          </Form.Item>
          {hasPassword ? (
            <Form.Item
              label={translate('Current password')}
              name="password"
              rules={[{ required: true, message: translate('Please input your password!') }]}
            >
              <Input.Password autoComplete="current-password" />
            </Form.Item>
          ) : (
            <Typography.Paragraph>
              {translate('Request a code within five minutes of signing in with Google or Yandex.')}
            </Typography.Paragraph>
          )}
          <Space wrap>
            <Button type="primary" htmlType="submit" loading={sending}>
              {translate('Send code')}
            </Button>
            <Button onClick={() => setEditing(false)}>{translate('Cancel')}</Button>
          </Space>
        </Form>
      )}
      {pending && (
        <EmailCodeForm
          email={pending.email}
          submitLabel="Confirm email change"
          backLabel="Cancel"
          onBack={() => {
            setPending(undefined);
            setEditing(false);
          }}
          onResend={() => userApi.requestEmailChange(pending.email, pending.password)}
          onConfirm={async (code) => {
            if (await userApi.confirmEmailChange(pending.email, code)) {
              message.success(translate('Email changed. Sign in again.'));
            }
          }}
        />
      )}
    </section>
  );
}
