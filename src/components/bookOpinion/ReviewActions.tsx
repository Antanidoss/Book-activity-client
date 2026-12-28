import { useState } from 'react';
import { Button, Dropdown, Input, Modal, Space } from 'antd';
import ReviewRating from './ReviewRating';
import { DeleteOutlined, EditOutlined, EllipsisOutlined } from '@ant-design/icons';
import { bookOpinionApi, isBadStatusCode } from 'api';
import type { Review } from 'query/bookOpinions';

type Props = {
  review: Review;
  onChanged: (updated: Review | null) => void;
};

export default function ReviewActions({ review, onChanged }: Props) {
  const [open, setOpen] = useState(false);
  const [action, setAction] = useState<'edit' | 'delete'>();
  const [description, setDescription] = useState(review.description);
  const [grade, setGrade] = useState(review.grade);
  const [saving, setSaving] = useState(false);
  const editing = action === 'edit';
  const invalid = editing && description.length > 1000;

  async function submit() {
    if (!action || saving || invalid) return;
    setSaving(true);
    try {
      const text = description.trim() ? description : '';
      const response = editing
        ? await bookOpinionApi.edit(review.id, grade, text)
        : await bookOpinionApi.remove(review.id);
      if (isBadStatusCode(response.status) || response.data?.success === false) return;
      setAction(undefined);
      onChanged(editing ? { ...review, grade, description: text } : null);
    } catch {
      // The API interceptor shows the localized error. Keep the draft for retry.
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Dropdown
        destroyOnHidden
        autoFocus
        placement="bottomRight"
        trigger={['click']}
        onOpenChange={setOpen}
        menu={{
          items: [
            {
              key: 'edit',
              icon: <EditOutlined />,
              label: 'Редактировать',
              onClick: () => {
                setGrade(review.grade);
                setDescription(review.description);
                setAction('edit');
              },
            },
            {
              key: 'delete',
              icon: <DeleteOutlined />,
              label: 'Удалить',
              danger: true,
              onClick: () => setAction('delete'),
            },
          ],
        }}
      >
        <Button
          aria-label="Действия с отзывом"
          aria-haspopup="menu"
          aria-expanded={open}
          icon={<EllipsisOutlined />}
        />
      </Dropdown>
      {action && (
        <Modal
          open
          title={editing ? 'Редактировать отзыв' : 'Удалить отзыв?'}
          okText={editing ? 'Сохранить' : 'Удалить'}
          cancelText="Отмена"
          okButtonProps={{ danger: !editing, disabled: invalid }}
          confirmLoading={saving}
          cancelButtonProps={{ disabled: saving }}
          onCancel={() => {
            if (!saving) setAction(undefined);
          }}
          onOk={submit}
        >
          {editing ? (
            <Space direction="vertical" size={16} style={{ width: '100%' }}>
              <Input.TextArea
                aria-label="Текст отзыва"
                placeholder="Текст отзыва (необязательно)"
                autoFocus
                rows={6}
                maxLength={1000}
                showCount
                disabled={saving}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
              <Space wrap>
                Оценка
                <ReviewRating value={grade} disabled={saving} onChange={setGrade} />
              </Space>
            </Space>
          ) : (
            'Отзыв, оценка и реакции будут удалены. Отменить это действие нельзя.'
          )}
        </Modal>
      )}
    </>
  );
}
