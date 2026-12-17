import { Button, Input, Modal, Space, message } from 'antd';
import { translate } from 'app/language';
import { useState } from 'react';
import { type DiaryEntry, reread, setDeadline } from './api';

export type DiaryDialog = 'plan' | 'history' | 'restart';

interface Props {
  dialog?: DiaryDialog;
  onClose: () => void;
  entry: DiaryEntry;
  fraction: number;
  today: string;
  refresh: () => void;
}

function date(value: string) {
  return new Date(value).toLocaleDateString('ru', { timeZone: 'UTC', dateStyle: 'medium' });
}

function pace(value: number, pages: number | null, target = false) {
  if (pages) {
    const amount = target
      ? Math.ceil(Number((value * pages).toFixed(6)))
      : Math.round(value * pages);

    return (amount || '<1') + ' ' + translate('pages/day');
  }

  const percent = target ? Math.ceil(value * 1000) / 10 : value * 100;

  return (
    (percent < 0.1 ? '<0,1' : percent.toLocaleString('ru', { maximumFractionDigits: 1 })) +
    '% ' +
    translate('per day')
  );
}

export default function BookDiary({ entry, fraction, today, refresh, dialog, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState(entry.deadline ?? '');
  const { number, activeBookId, pageCount, dailyFraction, forecast, deadline } = entry;
  const complete = fraction >= 1;
  const hint =
    forecast && dailyFraction
      ? translate('Estimated finish') +
        ' · ' +
        date(forecast) +
        ' · ' +
        pace(dailyFraction, pageCount)
      : translate('Forecast after three reading days in two weeks.');
  const restarting = dialog === 'restart';
  const history = dialog === 'history';

  function plan(end: string) {
    if (end < today) return translate('Pick a new date to suit your pace.');

    const days = Math.max(1, (Date.parse(end) - Date.parse(today)) / 86400000);

    return date(end) + ' · ' + pace((1 - fraction) / days, pageCount, true);
  }

  async function save() {
    if (busy) return;

    setBusy(true);
    try {
      if (restarting) await reread(activeBookId, number);
      else await setDeadline(activeBookId, number, draft || null);
      onClose();
      message.success(translate(restarting ? 'New reading started' : 'Plan saved'));
      refresh();
    } catch {
      // The HTTP interceptor displays the localized error. Keep the draft open.
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {number > 1 && (
        <span>
          {translate('Reading number')} {number}
        </span>
      )}
      {!complete &&
        (deadline ? (
          <span>
            {translate('Reading plan')} · {plan(deadline)}
          </span>
        ) : (
          forecast && (
            <span>
              {translate('Estimated finish')} · {date(forecast)}
            </span>
          )
        ))}
      {dialog && (
        <Modal
          open
          title={translate(
            history ? 'Reading history' : restarting ? 'Read this book again?' : 'Finish by',
          )}
          onCancel={onClose}
          onOk={save}
          confirmLoading={busy}
          closable={!busy}
          keyboard={!busy}
          maskClosable={!busy}
          cancelButtonProps={{ disabled: busy }}
          cancelText={translate('Cancel')}
          okButtonProps={{ disabled: !restarting && !!draft && draft < today }}
          okText={translate(restarting ? 'Start over' : 'Save')}
          footer={history ? null : undefined}
        >
          {history ? (
            entry.history.map((period) => (
              <p key={period.number}>
                <strong>
                  {translate('Reading number')} {period.number}
                </strong>
                <br />
                {date(period.started)} —{' '}
                {period.finished ? date(period.finished) : translate('Reading')}
                {period.seconds > 0 && (
                  <>
                    {' '}
                    · {Math.ceil(period.seconds / 60)} {translate('min.')}
                  </>
                )}
              </p>
            ))
          ) : restarting ? (
            <p>
              {translate(
                'Your progress will restart. Earlier readings, quotes and notes will remain. Each book counts once per year.',
              )}
            </p>
          ) : (
            <Space direction="vertical">
              <span>{hint}</span>
              <label>
                {translate('Desired finish date')}
                <Input
                  type="date"
                  min={today}
                  value={draft}
                  disabled={busy}
                  onChange={(e) => setDraft(e.target.value)}
                />
              </label>
              {draft && <span aria-live="polite">{plan(draft)}</span>}
              {draft && (
                <Button disabled={busy} onClick={() => setDraft('')}>
                  {translate('Clear date')}
                </Button>
              )}
            </Space>
          )}
        </Modal>
      )}
    </>
  );
}
