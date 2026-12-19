import React, { useEffect, useState } from 'react';
import { Button, Checkbox, Flex, Input, Spin, Typography } from 'antd';
import { apiErrorMessage, instanceAxios } from 'api';
import { translate } from 'app/language';
import { ShelfLabel, ShelfVisibility } from 'components/shelves/ShelfVisibility';

type Shelf = { id: string; name: string; containsBook: boolean; isPublic: boolean };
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
  const [name, setName] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [error, setError] = useState('');
  const [selection, setSelection] = useState<Shelf[]>();

  useEffect(() => {
    const refresh = () => {
      if (busy || !shelves) return;
      setSelection(shelves.filter((shelf) => value.includes(shelf.id)));
      onCreating(true);
    };

    window.addEventListener('focus', refresh);

    return () => window.removeEventListener('focus', refresh);
  }, [busy, shelves, value, onCreating]);

  useEffect(() => {
    let active = true;

    async function load() {
      const response = await instanceAxios
        .get<Shelf[]>(`/shelves?bookId=${encodeURIComponent(bookId)}`)
        .catch(() => null);
      if (!active) return;
      const next = Array.isArray(response?.data) ? response.data : null;
      setShelves(next);
      if (selection) {
        const valid = selection.filter((old) =>
          next?.some(
            (shelf) =>
              shelf.id === old.id && shelf.isPublic === old.isPublic && shelf.name === old.name,
          ),
        );
        if (valid.length !== selection.length) {
          onChange(valid.map((shelf) => shelf.id));
          setError(translate('Some shelves changed. Check your selection.'));
        }

        onCreating(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [bookId, selection, onChange, onCreating]);

  async function create() {
    const trimmed = name.trim();
    if (busy || !trimmed || !shelves || shelves.length >= shelfLimit) return;
    onCreating(true);
    setError('');
    try {
      const body = { name: trimmed, isPublic };
      const { data } = await instanceAxios.post<{ id: string }>('/shelves', body);
      if (!data?.id) throw new Error();
      setShelves([...shelves, { id: data.id, ...body, containsBook: false }]);
      onChange([...value, data.id]);
      setName('');
      setIsPublic(false);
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
        <Button disabled={busy} onClick={() => setSelection([])}>
          {translate('Try again')}
        </Button>
      </div>
    );
  if (!shelves) return <Spin size="small" />;

  return (
    <Flex vertical gap="small" style={{ marginTop: 16 }}>
      <Typography.Text strong>{translate('Personal shelves (optional)')}</Typography.Text>
      <Flex wrap gap="small" style={{ overflowWrap: 'anywhere' }}>
        {shelves.map(({ id, name, containsBook, isPublic }) => (
          <Checkbox
            key={id}
            checked={containsBook || value.includes(id)}
            disabled={busy || containsBook}
            onChange={(event) =>
              onChange(event.target.checked ? [...value, id] : value.filter((item) => item !== id))
            }
          >
            <ShelfLabel name={name} isPublic={isPublic} />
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
          <ShelfVisibility checked={isPublic} disabled={busy} onChange={setIsPublic} />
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
