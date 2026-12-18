import React, { useEffect, useState } from 'react';
import { Button, Checkbox, Flex, Input, Modal, Spin, Typography } from 'antd';
import { instanceAxios } from 'api';
import { translate } from 'app/language';
import { ShelfLabel, ShelfVisibility } from './ShelfVisibility';
import styles from './index.module.css';

type Shelf = { id: string; name: string; isPublic: boolean; containsBook: boolean };

function Shelves({
  bookId,
  onChange,
  saving,
  setSaving,
}: {
  bookId: string;
  onChange: () => void;
  saving: boolean;
  setSaving: (busy: boolean) => void;
}) {
  const [name, setName] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [items, setItems] = useState<Shelf[] | null>();
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    const refresh = () => setAttempt((value) => value + 1);
    window.addEventListener('focus', refresh);
    setLoading(true);
    instanceAxios
      .get<Shelf[]>(`/shelves?bookId=${bookId}`)
      .then(({ data }) => {
        if (active) setItems(Array.isArray(data) ? data : null);
      })
      .catch(() => {
        if (active) setItems(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
    };
  }, [bookId, attempt]);
  const busy = saving || loading;
  const reload = () => setAttempt((value) => value + 1);

  async function save(action: () => Promise<unknown>) {
    if (busy) return;
    setSaving(true);
    try {
      await action();
      onChange();
      reload();
    } catch {
      // The API interceptor displays the error. Keep the current selection for a retry.
    } finally {
      setSaving(false);
    }
  }

  if (items === null)
    return (
      <div role="alert">
        {translate('Could not load shelves.')}{' '}
        <Button onClick={reload}>{translate('Try again')}</Button>
      </div>
    );
  if (!items) return <Spin />;

  return (
    <Flex vertical gap="middle" className={styles.panel}>
      {items.length < 10 ? (
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            if (!name.trim()) return;
            void save(async () => {
              await instanceAxios.post('/shelves', { name: name.trim(), bookId, isPublic });
              setName('');
              setIsPublic(false);
            });
          }}
        >
          <Input
            aria-label={translate('Shelf name')}
            placeholder={translate('Shelf name')}
            maxLength={100}
            value={name}
            disabled={busy}
            onChange={(event) => setName(event.target.value)}
          />
          <Button htmlType="submit" type="primary" disabled={busy || !name.trim()}>
            {translate('Create and add')}
          </Button>
          <ShelfVisibility checked={isPublic} disabled={busy} onChange={setIsPublic} />
        </form>
      ) : (
        <Typography.Text type="secondary">
          {translate('You can create up to 10 personal shelves.')}
        </Typography.Text>
      )}
      {items.map((item) => (
        <Checkbox
          key={item.id}
          checked={item.containsBook}
          disabled={busy}
          onChange={() => {
            const url = `/shelves/${item.id}/books/${bookId}`;
            void save(() =>
              item.containsBook ? instanceAxios.delete(url) : instanceAxios.put(url),
            );
          }}
        >
          <ShelfLabel name={item.name} isPublic={item.isPublic} />
        </Checkbox>
      ))}
    </Flex>
  );
}

export function ShelfButton({ bookId }: { bookId: string }) {
  const [open, setOpen] = useState(false);
  const label = translate('Choose shelves');

  return (
    <>
      <Button onClick={() => setOpen(true)}>{label}</Button>
      {open && <ShelfModal bookId={bookId} onClose={() => setOpen(false)} />}
    </>
  );
}

export function ShelfModal({ bookId, onClose }: { bookId: string; onClose: () => void }) {
  const [changed, setChanged] = useState(false);
  const [saving, setSaving] = useState(false);
  const close = () => {
    if (saving) return;
    if (changed) window.dispatchEvent(new Event('shelves-updated'));
    onClose();
  };

  return (
    <Modal
      open
      title={translate('Choose shelves')}
      onCancel={close}
      closable={!saving}
      keyboard={!saving}
      maskClosable={!saving}
      footer={
        <Button disabled={saving} onClick={close}>
          {translate('Close')}
        </Button>
      }
    >
      <Shelves
        saving={saving}
        setSaving={setSaving}
        onChange={() => setChanged(true)}
        key={bookId}
        bookId={bookId}
      />
    </Modal>
  );
}
