import React, { useEffect, useState } from 'react';
import { Button, Checkbox, Flex, Input, Spin, Typography } from 'antd';
import { apiErrorMessage, instanceAxios } from 'api';
import { translate } from 'app/language';

type Shelf = { id: string; name: string; containsBook: boolean };
type Props = {
  bookId: string;
  value: string[];
  onChange: (ids: string[]) => void;
  busy: boolean;
  onCreating: (creating: boolean) => void;
};
const shelfLimit = 10;

export default function ShelfPicker({ bookId, value, onChange, busy, onCreating }: Props) {
  const [shelves, setShelves] = useState<Shelf[] | null>();
  const [attempt, setAttempt] = useState(0);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    instanceAxios
      .get<Shelf[]>(`/shelves?bookId=${encodeURIComponent(bookId)}`)
      .then(({ data }) => {
        if (active) setShelves(Array.isArray(data) ? data : null);
      })
      .catch(() => {
        if (active) setShelves(null);
      });

    return () => {
      active = false;
    };
  }, [bookId, attempt]);

  async function create() {
    const trimmed = name.trim();
    if (busy || !trimmed || !shelves || shelves.length >= shelfLimit) return;
    onCreating(true);
    setError('');
    try {
      const { data } = await instanceAxios.post<{ id: string }>('/shelves', { name: trimmed });
      if (!data?.id) throw new Error();
      setShelves([...shelves, { id: data.id, name: trimmed, containsBook: false }]);
      onChange([...value, data.id]);
      setName('');
      window.dispatchEvent(new Event('shelves-updated'));
    } catch (reason) {
      setError(apiErrorMessage((reason as { response?: { data?: unknown } })?.response?.data));
    } finally {
      onCreating(false);
    }
  }

  if (shelves === null)
    return (
      <div role="alert">
        {translate('Could not load shelves.')}{' '}
        <Button disabled={busy} onClick={() => setAttempt(attempt + 1)}>
          {translate('Try again')}
        </Button>
      </div>
    );
  if (!shelves) return <Spin size="small" />;

  return (
    <Flex vertical gap="small" style={{ marginTop: 16 }}>
      <Typography.Text strong>{translate('Personal shelves (optional)')}</Typography.Text>
      <Flex wrap gap="small" style={{ overflowWrap: 'anywhere' }}>
        {shelves.map(({ id, name, containsBook }) => (
          <Checkbox
            key={id}
            checked={containsBook || value.includes(id)}
            disabled={busy || containsBook}
            onChange={(event) =>
              onChange(event.target.checked ? [...value, id] : value.filter((item) => item !== id))
            }
          >
            {name}
          </Checkbox>
        ))}
      </Flex>
      {shelves.length >= shelfLimit ? (
        <Typography.Text type="secondary">
          {translate('You can create up to 10 personal shelves.')}
        </Typography.Text>
      ) : (
        <Flex wrap gap="small">
          <Input
            style={{ flex: '1 1 150px' }}
            aria-label={translate('Shelf name')}
            placeholder={translate('Shelf name')}
            maxLength={100}
            value={name}
            disabled={busy}
            onChange={(event) => setName(event.target.value)}
            onPressEnter={() => void create()}
          />
          <Button disabled={busy || !name.trim()} onClick={() => void create()}>
            {translate('Create shelf')}
          </Button>
        </Flex>
      )}
      {error && (
        <Typography.Text role="alert" type="danger">
          {error}
        </Typography.Text>
      )}
    </Flex>
  );
}
