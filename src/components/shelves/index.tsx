import React, { useCallback, useEffect, useState } from 'react';
import { Button, Checkbox, Flex, Input, Modal, Pagination, Spin, Typography } from 'antd';
import { Link } from 'react-router-dom';
import { instanceAxios } from 'api';
import { translate } from 'app/language';
import { BOOKS_PER_PAGE, ROUT_PAGE_NAME } from 'common/constants';
import BookMention from 'components/common/BookMention';
import type { ProfileBook } from 'query/users/models';
import styles from './index.module.css';

type Shelf = { id: string; name: string; count: number; containsBook: boolean };
const shelvesChanged = 'shelves-changed';

function useList<T>(url: string, bookCount?: number) {
  const [items, setItems] = useState<T[] | null>();
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let active = true;
    setLoading(true);
    instanceAxios
      .get<T[]>(url)
      .then(({ data }) => {
        if (active) setItems(data);
      })
      .catch(() => {
        if (active) setItems(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [url, attempt, bookCount]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);

  return { items, reload, loading };
}

function Retry({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert">
      {translate('Could not load shelves.')}{' '}
      <Button onClick={onRetry}>{translate('Try again')}</Button>
    </div>
  );
}

function ShelfBooks({
  shelf,
  busy,
  remove,
}: {
  shelf: Shelf;
  busy: boolean;
  remove: (id: string) => void;
}) {
  const [page, setPage] = useState(1);
  const current = Math.min(page, Math.max(1, Math.ceil(shelf.count / BOOKS_PER_PAGE)));
  const skip = (current - 1) * BOOKS_PER_PAGE;
  const { items, reload, loading } = useList<ProfileBook>(
    `/shelves/${shelf.id}/books?skip=${skip}`,
    shelf.count,
  );

  if (loading) return <Spin />;
  if (items === null) return <Retry onRetry={reload} />;
  if (!items) return <Spin />;
  if (!items.length)
    return (
      <div>
        {translate('This shelf is empty.')}{' '}
        <Link to={ROUT_PAGE_NAME.ALL_BOOKS}>{translate('Explore the library')}</Link>
      </div>
    );

  return (
    <>
      <div className={styles.books}>
        {items.map((book) => (
          <Flex key={book.id} vertical gap="small">
            <BookMention book={book} />
            <Button disabled={busy} onClick={() => remove(book.id)}>
              {translate('Remove from shelf')}
            </Button>
          </Flex>
        ))}
      </div>
      <Pagination
        hideOnSinglePage
        current={current}
        total={shelf.count}
        pageSize={BOOKS_PER_PAGE}
        showSizeChanger={false}
        onChange={setPage}
      />
    </>
  );
}

function Shelves({ bookId }: { bookId?: string }) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { items, reload, loading } = useList<Shelf>(
    bookId ? `/shelves?bookId=${bookId}` : '/shelves',
  );
  const busy = saving || loading;
  const shelf = items?.find((item) => item.id === selected);

  useEffect(() => {
    window.addEventListener(shelvesChanged, reload);

    return () => window.removeEventListener(shelvesChanged, reload);
  }, [reload]);

  async function save(action: () => Promise<unknown>) {
    if (busy) return;
    setSaving(true);
    try {
      await action();
      window.dispatchEvent(new Event(shelvesChanged));
    } catch {
      // The API interceptor displays the error. Keep the current selection for a retry.
    } finally {
      setSaving(false);
    }
  }

  if (items === null) return <Retry onRetry={reload} />;
  if (!items) return <Spin />;

  return (
    <Flex vertical gap="middle" className={styles.panel}>
      <Typography.Text type="secondary">
        {translate('Only you can see your shelves.')}
      </Typography.Text>
      <form
        className={styles.form}
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          void save(async () => {
            await instanceAxios.post('/shelves', { name: name.trim(), bookId });
            setName('');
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
          {translate(bookId ? 'Create and add' : 'Create shelf')}
        </Button>
      </form>
      {bookId ? (
        items.map((item) => (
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
            {item.name}
          </Checkbox>
        ))
      ) : (
        <Flex wrap gap="small">
          {items.map((item) => (
            <Button
              key={item.id}
              className={styles.shelf}
              aria-pressed={selected === item.id}
              type={selected === item.id ? 'primary' : 'default'}
              onClick={() => setSelected(item.id)}
            >
              {item.name} ({item.count})
            </Button>
          ))}
        </Flex>
      )}
      {shelf && (
        <>
          <Flex align="center" justify="space-between" gap="small" wrap>
            <Typography.Text strong>{shelf.name}</Typography.Text>
            <Button danger disabled={busy} onClick={() => setConfirmDelete(true)}>
              {translate('Delete shelf')}
            </Button>
          </Flex>
          <Modal
            title={translate('Delete shelf?')}
            open={confirmDelete}
            okText={translate('Delete')}
            cancelText={translate('Cancel')}
            okButtonProps={{ danger: true }}
            confirmLoading={busy}
            onCancel={() => setConfirmDelete(false)}
            onOk={() =>
              void save(async () => {
                await instanceAxios.delete(`/shelves/${shelf.id}`);
                setConfirmDelete(false);
                setSelected(undefined);
              })
            }
          >
            <strong className={styles.panel}>{shelf.name}</strong>
            <p>{translate('Books and reading progress will be kept.')}</p>
          </Modal>
          <ShelfBooks
            key={shelf.id}
            shelf={shelf}
            busy={busy}
            remove={(id) =>
              void save(() => instanceAxios.delete(`/shelves/${shelf.id}/books/${id}`))
            }
          />
        </>
      )}
    </Flex>
  );
}

export function ShelfButton({ bookId }: { bookId?: string }) {
  const [open, setOpen] = useState(false);
  const label = translate(bookId ? 'Choose shelves' : 'My shelves');

  return (
    <>
      <Button onClick={() => setOpen(true)}>{label}</Button>
      {open && <ShelfModal bookId={bookId} onClose={() => setOpen(false)} />}
    </>
  );
}

export function ShelfModal({ bookId, onClose }: { bookId?: string; onClose: () => void }) {
  return (
    <Modal
      open
      width={bookId ? 520 : 800}
      title={translate(bookId ? 'Choose shelves' : 'My shelves')}
      onCancel={onClose}
      footer={<Button onClick={onClose}>{translate('Close')}</Button>}
    >
      <Shelves key={bookId} bookId={bookId} />
    </Modal>
  );
}
