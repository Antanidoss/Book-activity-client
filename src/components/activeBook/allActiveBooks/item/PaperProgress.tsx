import { Input, Modal } from 'antd';
import { isAxiosError } from 'axios';
import { translate } from 'app/language';
import { readerApi } from 'components/reader/api';
import React, { useState } from 'react';

type Props = {
  id: string;
  page: number;
  total: number;
  timeOfUpdate: string;
  refresh: () => void;
  onClose: () => void;
};

export default function PaperProgress({ id, page, total, timeOfUpdate, refresh, onClose }: Props) {
  const [draft, setDraft] = useState<{ value: string; expectedUpdate: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const next = Number(draft?.value);
  const valid =
    draft !== null &&
    draft.value.trim() !== '' &&
    Number.isInteger(next) &&
    next >= 0 &&
    next <= total &&
    next !== page;

  async function save() {
    if (saving || !valid) return;

    setSaving(true);
    try {
      await readerApi.updatePaperPage(id, next, draft.expectedUpdate);
      window.dispatchEvent(new Event('paper-progress-changed'));
      onClose();
      refresh();
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 409) {
        setDraft(null);
        refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      title={translate('Update progress')}
      width={360}
      onCancel={onClose}
      onOk={save}
      confirmLoading={saving}
      okButtonProps={{ disabled: !valid }}
      cancelButtonProps={{ disabled: saving }}
      maskClosable={!saving}
      closable={!saving}
      keyboard={!saving}
      okText={translate('Save')}
      cancelText={translate('Cancel')}
    >
      <label>
        {translate('Current page')}
        <Input
          autoFocus
          type="number"
          min={0}
          max={total}
          step={1}
          suffix={'/ ' + total}
          aria-label={translate('Current page')}
          value={draft?.value ?? String(page)}
          disabled={saving}
          onPressEnter={save}
          onFocus={(event) => event.target.select()}
          onChange={(event) =>
            setDraft({
              value: event.target.value,
              expectedUpdate: draft?.expectedUpdate ?? timeOfUpdate,
            })
          }
        />
      </label>
    </Modal>
  );
}
