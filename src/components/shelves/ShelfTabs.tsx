import React, { useEffect, useId, useRef, useState } from 'react';
import { Button, Dropdown, Input, type MenuProps, Modal } from 'antd';
import { EllipsisOutlined, HolderOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { instanceAxios } from 'api';
import { translate } from 'app/language';
import styles from './ShelfTabs.module.css';

type Props = {
  value: string;
  onChange: (id: string) => void;
  version: number;
  onRefresh: () => void;
};
type Shelf = { id: string; name: string };
type Layout = { shelves: Shelf[]; order: string[] };
type Dialog = { action: 'create' } | { action: 'rename' | 'delete'; shelf: Shelf };

const statuses = ['Reading', 'Finished', 'Want to read'];
const defaults = statuses.map((id) => ({ id, name: translate(id) }));
const all = { id: 'All', name: translate('All') };
const limitMessage = translate('You can create up to 10 personal shelves.');
const dragHint = translate('Drag to reorder or press Alt and the left or right arrow');
const shelfId = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

function orderedShelves({ shelves, order }: Layout) {
  if (!Array.isArray(shelves) || !Array.isArray(order)) throw new Error();
  const byId = new Map(defaults.map((item) => [item.id, item]));
  for (const shelf of shelves) {
    if (
      typeof shelf?.id !== 'string' ||
      !shelfId.test(shelf.id) ||
      typeof shelf.name !== 'string' ||
      !shelf.name.trim() ||
      byId.has(shelf.id)
    )
      throw new Error();
    byId.set(shelf.id, shelf);
  }

  if (order.length !== byId.size || new Set(order).size !== byId.size) throw new Error();

  return order.map((id) => {
    const item = byId.get(id);
    if (!item) throw new Error();

    return item;
  });
}

export default function ShelfTabs({ value, onChange, version, onRefresh }: Props) {
  const group = useId();
  const [items, setItems] = useState<Shelf[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<Dialog>();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [target, setTarget] = useState<string>();
  const drag = useRef<{ pointer: number; x: number; moved: boolean }>();
  const selected = useRef<HTMLDivElement>(null);
  const full = (items?.length ?? 0) >= defaults.length + 10;
  const deleting = dialog?.action === 'delete';
  const invalid = !deleting && (!name.trim() || (dialog?.action === 'create' && full));
  const selectedIndex = items?.findIndex((item) => item.id === value);

  useEffect(() => {
    let active = true;

    async function load() {
      try {
        const { data } = await instanceAxios.get<Layout>('/shelves/layout');
        if (active) {
          setItems(orderedShelves(data));
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [version, attempt]);

  useEffect(() => {
    if (value !== 'All' && selectedIndex === -1) onChange('All');
  }, [value, selectedIndex, onChange]);

  useEffect(() => {
    const tab = selected.current;
    const row = tab?.parentElement;
    if (!tab || !row) return;
    const left = tab.offsetLeft - row.scrollLeft;
    if (left < 0) row.scrollLeft += left;
    else if (left + tab.offsetWidth > row.clientWidth)
      row.scrollLeft += left + tab.offsetWidth - row.clientWidth;
  }, [value, selectedIndex]);

  async function save(action: () => Promise<void>) {
    if (saving) return;
    setSaving(true);
    try {
      await action();
      setDialog(undefined);
      onRefresh();
    } catch (reason) {
      const code = (reason as { response?: { data?: { errorCode?: number } } })?.response?.data
        ?.errorCode;
      if (code === 4206) setError(limitMessage);
      else if (code === 4204)
        setError(translate('Enter a shelf name of up to 100 characters on one line.'));
      else if (code === 4207) setAttempt((n) => n + 1);
    } finally {
      setSaving(false);
    }
  }

  function move(from: number, to: number) {
    if (!items || from === to || from < 0 || to < 0 || to >= items.length) return;
    const next = [...items];
    next.splice(from, 1);
    next.splice(to, 0, items[from]);
    void save(async () => {
      await instanceAxios.put(
        '/shelves/order',
        next.map((item) => item.id),
      );
      setItems(next);
    });
  }

  function open(next: Dialog) {
    setName(next.action === 'rename' ? next.shelf.name : '');
    setError('');
    setDialog(next);
  }

  function submit() {
    if (!dialog || !items || invalid) return;
    const body = { name: name.trim() };
    void save(async () => {
      if (dialog.action === 'create') {
        const response = await instanceAxios.post<{ id: string }>('/shelves', body);
        const id = response?.data?.id;
        if (typeof id !== 'string' || !shelfId.test(id) || items.some((item) => item.id === id))
          return;
        setItems([...items, { id, ...body }]);
        onChange(id);

        return;
      }

      const { id } = dialog.shelf;
      if (dialog.action === 'rename') {
        await instanceAxios.put('/shelves/' + id, body);
        setItems(items.map((item) => (item.id === id ? { id, ...body } : item)));
      } else {
        await instanceAxios.delete('/shelves/' + id);
        setItems(items.filter((item) => item.id !== id));
      }
    });
  }

  function menu(shelf: Shelf, index: number): MenuProps {
    const custom = !statuses.includes(shelf.id);

    return {
      items: [
        { key: 'left', label: translate('Move left'), disabled: index === 0 },
        { key: 'right', label: translate('Move right'), disabled: index + 1 === items?.length },
        custom ? { key: 'rename', label: translate('Rename shelf') } : null,
        custom ? { key: 'delete', label: translate('Delete shelf'), danger: true } : null,
      ],
      onClick: ({ key }) => {
        if (key === 'left' || key === 'right') move(index, index + (key === 'left' ? -1 : 1));
        else if (key === 'rename' || key === 'delete') open({ action: key, shelf });
      },
    };
  }

  function pointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (
      !start ||
      start.pointer !== event.pointerId ||
      (Math.abs(event.clientX - start.x) < 5 && !start.moved)
    )
      return;
    start.moved = true;
    const row = event.currentTarget;
    const { left, right } = row.getBoundingClientRect();
    if (event.clientX < left + 24) row.scrollLeft -= 12;
    if (event.clientX > right - 24) row.scrollLeft += 12;
    setTarget(
      document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-shelf]')
        ?.dataset.shelf,
    );
  }

  const title = translate(
    deleting ? 'Delete shelf?' : dialog?.action === 'rename' ? 'Rename shelf' : 'Create shelf',
  );

  return (
    <div className={styles.bar}>
      <div
        className={styles.tabs}
        role="radiogroup"
        aria-label={translate('Reading status')}
        onPointerMove={pointerMove}
        onPointerCancel={() => {
          drag.current = undefined;
          setTarget(undefined);
        }}
        onClickCapture={(event) => {
          if (drag.current?.moved && event.detail) {
            event.preventDefault();
            event.stopPropagation();
          }

          drag.current = undefined;
        }}
      >
        {[all, ...(items ?? defaults)].map((shelf, position) => {
          const { id, name: label } = shelf;
          const index = position - 1;
          const custom = index >= 0 && !statuses.includes(id);
          const movable = items && index >= 0;
          const checked = value === id;

          return (
            <div
              key={id}
              className={styles.tab}
              data-shelf={id}
              data-active={checked}
              data-target={movable && target === id}
              ref={checked ? selected : undefined}
              onPointerDown={(event) => {
                if (event.button !== 0 || !event.isPrimary) return;
                drag.current = undefined;
                if (!movable || saving) return;
                drag.current = { pointer: event.pointerId, x: event.clientX, moved: false };
                (event.target as Element).setPointerCapture?.(event.pointerId);
              }}
              onPointerUp={(event) => {
                if (drag.current?.pointer !== event.pointerId) return;
                if (drag.current.moved && items)
                  move(
                    index,
                    items.findIndex((item) => item.id === target),
                  );
                drag.current.pointer = -1;
                setTarget(undefined);
              }}
              onKeyDown={(event) => {
                if (!movable || !event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key))
                  return;
                event.preventDefault();
                move(index, index + (event.key === 'ArrowLeft' ? -1 : 1));
              }}
            >
              <label title={label}>
                <input
                  type="radio"
                  aria-label={label}
                  name={group}
                  value={id}
                  checked={checked}
                  aria-keyshortcuts={movable ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined}
                  onChange={() => onChange(id)}
                />
                {label}
              </label>
              {movable && (
                <Dropdown trigger={['click']} autoFocus menu={menu(shelf, index)}>
                  <Button
                    type="text"
                    disabled={saving}
                    className={styles.handle}
                    aria-label={translate('Shelf actions') + ' ' + label}
                    title={dragHint}
                    icon={custom ? <EllipsisOutlined /> : <HolderOutlined />}
                  />
                </Dropdown>
              )}
            </div>
          );
        })}
      </div>
      {failed ? (
        <Button
          aria-label={translate('Try again')}
          title={translate('Could not load shelves.')}
          icon={<ReloadOutlined />}
          onClick={() => setAttempt((n) => n + 1)}
        />
      ) : (
        items && (
          <Button
            aria-label={translate('Create shelf')}
            title={full ? limitMessage : translate('Create shelf')}
            disabled={saving || full}
            icon={<PlusOutlined />}
            onClick={() => open({ action: 'create' })}
          />
        )
      )}
      {dialog && (
        <Modal
          open
          width={380}
          title={title}
          onCancel={() => setDialog(undefined)}
          onOk={submit}
          confirmLoading={saving}
          keyboard={!saving}
          maskClosable={!saving}
          closable={!saving}
          okText={translate(
            deleting ? 'Delete' : dialog.action === 'rename' ? 'Save' : 'Create shelf',
          )}
          cancelText={translate('Cancel')}
          cancelButtonProps={{ disabled: saving }}
          okButtonProps={{ danger: deleting, disabled: invalid }}
        >
          {deleting ? (
            <>
              <strong className={styles.name}>{dialog.shelf.name}</strong>
              <p>{translate('Books and reading progress will be kept.')}</p>
            </>
          ) : (
            <Input
              autoFocus
              aria-label={translate('Shelf name')}
              placeholder={translate('Shelf name')}
              maxLength={100}
              disabled={saving}
              value={name}
              onPressEnter={submit}
              onChange={(event) => {
                setName(event.target.value);
                setError('');
              }}
            />
          )}
          {error && (
            <div role="alert" className={styles.error}>
              {error}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
