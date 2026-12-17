import { Button, Input, Space } from 'antd';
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
};

export default function PaperProgress({ id, page, total, timeOfUpdate, refresh }: Props) {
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

  return (
    <Space direction="vertical">
      <span>
        {translate('Reading on paper')} · {translate('Page')} {page} / {total}
      </span>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (saving || !valid) return;
          setSaving(true);
          try {
            await readerApi.updatePaperPage(id, next, draft.expectedUpdate);
            window.dispatchEvent(new Event('paper-progress-changed'));
            setDraft(null);
            refresh();
          } catch (error) {
            if (isAxiosError(error) && error.response?.status === 409) {
              setDraft(null);
              refresh();
            }
          } finally {
            setSaving(false);
          }
        }}
      >
        <Space wrap align="end">
          <label>
            {translate('Current page')}
            <Input
              type="number"
              min={0}
              max={total}
              step={1}
              value={draft?.value ?? String(page)}
              disabled={saving}
              onChange={(event) =>
                setDraft({
                  value: event.target.value,
                  expectedUpdate: draft?.expectedUpdate ?? timeOfUpdate,
                })
              }
            />
          </label>
          <Button htmlType="submit" loading={saving} disabled={!valid}>
            {translate('Update progress')}
          </Button>
        </Space>
      </form>
    </Space>
  );
}
