import { Button, Input, Space } from 'antd';
import { isAxiosError } from 'axios';
import { translate } from 'app/language';
import { readerApi } from 'components/reader/api';
import React, { useState } from 'react';

type Props = {
  id: string;
  page: number;
  total: number;
  refresh: () => void;
};

export default function PaperProgress({ id, page, total, refresh }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const next = Number(draft);
  const valid =
    draft !== null && draft.trim() !== '' && Number.isInteger(next) && next > page && next <= total;

  return (
    <Space direction="vertical">
      <span>
        {translate('Reading on paper')} · {translate('Page')} {page} / {total}
      </span>
      {page < total && (
        <form
          onSubmit={async (event) => {
            event.preventDefault();
            if (saving || !valid) return;
            setSaving(true);
            try {
              await readerApi.updatePaperPage(id, next);
              setDraft(null);
              refresh();
            } catch (error) {
              if (isAxiosError(error) && error.response?.status === 409) refresh();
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
                min={page}
                max={total}
                step={1}
                value={draft ?? String(page)}
                disabled={saving}
                onChange={(event) => setDraft(event.target.value)}
              />
            </label>
            <Button htmlType="submit" loading={saving} disabled={!valid}>
              {translate('Update progress')}
            </Button>
          </Space>
        </form>
      )}
    </Space>
  );
}
