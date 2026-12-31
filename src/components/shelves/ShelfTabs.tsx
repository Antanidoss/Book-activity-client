import React, { useEffect, useId, useRef, useState } from 'react';
import { Button, Dropdown, Flex, Input, type MenuProps, Modal } from 'antd';
import { EllipsisOutlined, HolderOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import {
  type CollisionDetection,
  DndContext,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { restrictToHorizontalAxis, restrictToParentElement } from '@dnd-kit/modifiers';
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  useSortable,
} from '@dnd-kit/sortable';
import { instanceAxios } from 'api';
import { translate } from 'app/language';
import { ShelfVisibility } from './ShelfVisibility';
import styles from './ShelfTabs.module.css';

type Props = {
  value: string | undefined;
  onChange: (id: string) => void;
  version: number;
  onRefresh: () => void;
};
type Shelf = { id: string; name: string; isPublic?: boolean };
type Layout = { shelves: Shelf[]; order: string[]; allIndex?: number };
type Dialog = { action: 'create' } | { action: 'edit' | 'delete'; shelf: Shelf };

const statuses = ['All', 'Reading', 'Finished', 'Want to read'];
const defaults = statuses.map((id) => ({ id, name: translate(id) }));
const limitMessage = translate('You can create up to 10 personal shelves.');
const dragHint = translate('Drag to reorder or press Alt and the left or right arrow');
const shelfId = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

// A wide tab can reach the end of the row without its center reaching the last narrow tab.
const closestSlot: CollisionDetection = ({ active, collisionRect, droppableRects }) => {
  const start = droppableRects.get(active.id);
  if (!start) return [];
  const edge = collisionRect.left < start.left ? 'left' : 'right';
  let closest = active.id;
  let distance = Math.abs(collisionRect[edge] - start[edge]);
  for (const [id, rect] of droppableRects) {
    const delta = Math.abs(collisionRect[edge] - rect[edge]);
    if (delta < distance) {
      closest = id;
      distance = delta;
    }
  }

  return [{ id: closest }];
};

function orderedShelves({ shelves, order, allIndex = 0 }: Layout) {
  if (!Array.isArray(shelves) || !Array.isArray(order)) throw new Error();
  if (!Number.isInteger(allIndex) || allIndex < 0 || allIndex > order.length) throw new Error();
  const ids = [...order];
  ids.splice(allIndex, 0, 'All');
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

  if (ids.length !== byId.size || new Set(ids).size !== byId.size) throw new Error();

  return ids.map((id) => {
    const item = byId.get(id);
    if (!item) throw new Error();

    return item;
  });
}

function SortableTab({
  id,
  checked,
  disabled,
  children,
  onKeyDown,
}: React.PropsWithChildren<{
  id: string;
  checked: boolean;
  disabled: boolean;
  onKeyDown: React.KeyboardEventHandler;
}>) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({
    id,
    disabled,
  });
  const pending = useRef<React.PointerEvent>();

  return (
    <div
      ref={setNodeRef}
      className={styles.tab}
      data-shelf={id}
      data-active={checked}
      data-dragging={isDragging}
      style={{ transform: transform ? `translateX(${transform.x}px)` : undefined, transition }}
      onPointerDown={(event) => {
        if (!listeners || event.button !== 0 || !event.isPrimary) return;
        if (event.pointerType === 'touch' && !(event.target as Element).closest('button')) return;
        pending.current = event;
        (event.target as Element).setPointerCapture?.(event.pointerId);
      }}
      onPointerMove={(event) => {
        // Activate before the sensor sees this move, even if it's the only move before release.
        const start = pending.current;
        if (
          !start ||
          start.pointerId !== event.pointerId ||
          Math.abs(event.clientX - start.clientX) < 5
        )
          return;
        pending.current = undefined;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        listeners?.onPointerDown(start);
      }}
      onPointerUp={() => {
        pending.current = undefined;
      }}
      onPointerCancel={() => {
        pending.current = undefined;
      }}
      onTouchStart={(event) => {
        if (!pending.current) listeners?.onTouchStart(event);
      }}
      onTouchEndCapture={(event) => {
        if (isDragging) event.preventDefault();
      }}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>
  );
}

export default function ShelfTabs({ value, onChange, version, onRefresh }: Props) {
  const group = useId();
  const [items, setItems] = useState<Shelf[]>();
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<Dialog>();
  const [name, setName] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [error, setError] = useState('');
  const rowRef = useRef<HTMLDivElement>(null);
  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
  );
  const full = (items?.length ?? 0) >= defaults.length + 10;
  const deleting = dialog?.action === 'delete';
  const edited = dialog?.action === 'edit' ? dialog.shelf : undefined;
  const latest = edited && items?.find((item) => item.id === edited.id);
  const conflict =
    edited && (failed || latest?.name !== edited.name || latest?.isPublic !== edited.isPublic);
  const invalid =
    !deleting && (!name.trim() || loading || !!conflict || (dialog?.action === 'create' && full));
  const selectedIndex = items?.findIndex((item) => item.id === value);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      try {
        const { data } = await instanceAxios.get<Layout>('/shelves/layout', { timeout: 10_000 });
        if (active) {
          setItems(orderedShelves(data));
          setFailed(false);
        }
      } catch {
        if (active) setFailed(true);
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [version, attempt]);

  useEffect(() => {
    if (value === undefined) {
      if (items || failed) onChange(items?.[0].id ?? 'All');
    } else if (selectedIndex === -1) onChange('All');
  }, [value, items, failed, selectedIndex, onChange]);

  useEffect(() => {
    const row = rowRef.current;
    const tab = row?.querySelector<HTMLElement>('[data-active="true"]');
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
    const next = arrayMove(items, from, to);
    void save(async () => {
      setItems(next);
      try {
        await instanceAxios.put(
          '/shelves/order',
          next.map((item) => item.id),
        );
      } catch (error) {
        setItems((current) => (current === next ? items : current));
        throw error;
      }
    });
  }

  function open(next: Dialog) {
    setName(next.action === 'edit' ? next.shelf.name : '');
    setIsPublic(next.action === 'edit' && next.shelf.isPublic === true);
    setError('');
    setDialog(next);
  }

  function submit() {
    if (!dialog || !items || invalid) return;
    const trimmed = name.trim();
    void save(async () => {
      if (dialog.action === 'create') {
        const body = { name: trimmed, isPublic };
        const response = await instanceAxios.post<{ id: string }>('/shelves', body);
        const id = response?.data?.id;
        if (typeof id !== 'string' || !shelfId.test(id) || items.some((item) => item.id === id))
          return;
        setItems([...items, { id, ...body }]);
        onChange(id);

        return;
      }

      const { id } = dialog.shelf;
      if (dialog.action === 'edit') {
        const body =
          isPublic === (dialog.shelf.isPublic ?? false)
            ? { name: trimmed }
            : { name: trimmed, isPublic };
        await instanceAxios.put('/shelves/' + id, body);
        setItems(items.map((item) => (item.id === id ? { ...item, ...body } : item)));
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
        custom ? { key: 'edit', label: translate('Edit shelf') } : null,
        custom ? { key: 'delete', label: translate('Delete shelf'), danger: true } : null,
      ],
      onClick: ({ key }) => {
        if (key === 'left' || key === 'right') move(index, index + (key === 'left' ? -1 : 1));
        else if (key === 'edit' || key === 'delete') open({ action: key, shelf });
      },
    };
  }

  function radio({ id, name: label }: Shelf) {
    return (
      <label title={label}>
        <input
          type="radio"
          aria-label={label}
          name={group}
          value={id}
          checked={value === id}
          aria-keyshortcuts={items ? 'Alt+ArrowLeft Alt+ArrowRight' : undefined}
          onChange={() => onChange(id)}
        />
        {label}
      </label>
    );
  }

  const title = translate(
    deleting ? 'Delete shelf?' : dialog?.action === 'edit' ? 'Edit shelf' : 'Create shelf',
  );

  return (
    <div className={styles.bar}>
      <div
        className={styles.tabs}
        role="radiogroup"
        aria-label={translate('Reading status')}
        ref={rowRef}
      >
        <DndContext
          sensors={sensors}
          modifiers={[restrictToParentElement, restrictToHorizontalAxis]}
          autoScroll={{ canScroll: (node) => node === rowRef.current }}
          collisionDetection={closestSlot}
          accessibility={{
            screenReaderInstructions: { draggable: dragHint },
            announcements: {
              onDragStart: ({ active }) => items?.find((item) => item.id === active.id)?.name,
              onDragOver: ({ over }) => items?.find((item) => item.id === over?.id)?.name,
              onDragEnd: ({ active }) => items?.find((item) => item.id === active.id)?.name,
              onDragCancel: () => translate('Cancel'),
            },
          }}
          onDragEnd={({ active, over }) => {
            if (items && over)
              move(
                items.findIndex((item) => item.id === active.id),
                items.findIndex((item) => item.id === over.id),
              );
          }}
        >
          <SortableContext items={items ?? defaults} strategy={horizontalListSortingStrategy}>
            <div className={styles.sortable}>
              {(items ?? defaults).map((shelf, index) => {
                const { id, name: label } = shelf;
                const custom = !statuses.includes(id);

                return (
                  <SortableTab
                    key={id}
                    id={id}
                    checked={value === id}
                    disabled={!items || saving}
                    onKeyDown={(event) => {
                      if (
                        !items ||
                        !event.altKey ||
                        !['ArrowLeft', 'ArrowRight'].includes(event.key)
                      )
                        return;
                      event.preventDefault();
                      move(index, index + (event.key === 'ArrowLeft' ? -1 : 1));
                    }}
                  >
                    {radio(shelf)}
                    {items && (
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
                  </SortableTab>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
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
            deleting ? 'Delete' : dialog.action === 'edit' ? 'Save' : 'Create shelf',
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
            <Flex vertical gap="small">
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
              <ShelfVisibility checked={isPublic} disabled={saving} onChange={setIsPublic} />
            </Flex>
          )}
          {(error || conflict) && (
            <div role="alert" className={styles.error}>
              {conflict ? translate('Reopen the shelf to check its current settings.') : error}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
