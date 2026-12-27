import { ClockCircleOutlined, PauseCircleOutlined } from '@ant-design/icons';
import { Button, Input, Modal, Popconfirm, Space, message } from 'antd';
import { instanceAxios } from 'api';
import { translate } from 'app/language';
import { useContext, useEffect, useState, type MutableRefObject } from 'react';
import {
  Timer,
  base,
  changed,
  duration,
  type Page,
  type Session,
  type TimerControls,
} from './TimerProvider';

export { TimerProvider } from './TimerProvider';

const idleMs = 5 * 60_000;

export type ReaderActivityState = { input?: () => void; sessionId?: string };

export function ReaderActivity({
  activeBookId,
  fileVersion,
  readingNumber,
  activity,
}: {
  activeBookId: string;
  fileVersion: string;
  readingNumber: number;
  activity: MutableRefObject<ReaderActivityState>;
}) {
  const enabled = useContext(Timer)?.session === null;
  useEffect(() => {
    if (!enabled) return;
    const state = activity.current;
    let started: number;
    let lastInput: number;
    let interval: number;
    let idle: number;

    const save = (closing: boolean) => {
      const elapsed = Math.min(Date.now(), lastInput + idleMs) - started;
      const seconds = Math.max(0, Math.floor(elapsed / 1000));
      if (closing && !seconds) return;
      void instanceAxios
        .post(base + '/activity/' + encodeURIComponent(activeBookId), null, {
          params: { fileVersion, readingNumber, sessionId: state.sessionId, seconds },
          adapter: 'fetch',
          fetchOptions: { keepalive: true },
          validateStatus: (status) => status === 204 || status === 409,
        })
        .then(({ status }) => {
          if (closing && status === 204) {
            window.dispatchEvent(new Event('reading-updated'));
            localStorage.setItem(changed, 'finish:' + crypto.randomUUID());
          }
        })
        .catch(() => {
          // The next checkpoint sends the cumulative time again.
        });
    };

    const pause = () => {
      if (!state.sessionId) return;
      window.clearInterval(interval);
      window.clearTimeout(idle);
      save(true);
      state.sessionId = undefined;
    };

    const resume = () => {
      if (document.hidden) return;
      const now = Date.now();
      if (state.sessionId && now - lastInput >= idleMs) pause();
      lastInput = now;
      window.clearTimeout(idle);
      idle = window.setTimeout(pause, idleMs);
      if (state.sessionId) return;
      state.sessionId = crypto.randomUUID();
      started = now;
      save(false);
      interval = window.setInterval(() => save(false), 30_000);
    };

    const visibility = (event: Event) => {
      if (event.type === 'pagehide' || document.hidden) {
        state.input = undefined;
        pause();

        return;
      }

      state.input = resume;
      resume();
    };

    state.input = resume;
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', visibility);
    window.addEventListener('pageshow', visibility);
    queueMicrotask(() => {
      if (state.input === resume) resume();
    });

    return () => {
      state.input = undefined;

      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', visibility);
      window.removeEventListener('pageshow', visibility);
      pause();
    };
  }, [enabled, activeBookId, fileVersion, readingNumber, activity]);

  return null;
}

type ButtonProps = {
  activeBookId?: string;
  beforeFinish?: () => Promise<boolean>;
};

export function TimerButton({ activeBookId, beforeFinish }: ButtonProps) {
  const timer = useContext(Timer);
  if (!timer) return null;
  const { session, busy, update } = timer;

  if (!session) {
    if (!activeBookId || beforeFinish) return null;
    const label = translate('Start reading timer');

    return (
      <Button
        title={label}
        aria-label={label}
        icon={<ClockCircleOutlined />}
        disabled={busy}
        onClick={() => update('start/' + encodeURIComponent(activeBookId))}
      />
    );
  }

  if (activeBookId && activeBookId !== session.activeBookId && !beforeFinish) return null;

  return (
    <CurrentTimer
      key={session.id}
      session={session}
      busy={busy}
      update={update}
      beforeFinish={session.activeBookId === activeBookId ? beforeFinish : undefined}
    />
  );
}

function CurrentTimer({
  session,
  busy,
  update,
  beforeFinish,
}: TimerControls & ButtonProps & { session: Session }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Page | null>(null);
  const [saving, setSaving] = useState(false);
  const [, tick] = useState(0);
  const { elapsedSeconds, paused, title, id, paperPageCount, bookUpdatedAt } = session;
  useEffect(() => {
    if (paused) return;
    const interval = window.setInterval(() => tick((value) => value + 1), 1000);

    return () => window.clearInterval(interval);
  }, [paused]);

  const label = translate(paused ? 'Timer paused' : 'Reading timer');
  const time = duration(
    elapsedSeconds + (paused ? 0 : Math.max(0, Math.floor((Date.now() - session.received) / 1000))),
  );
  const page = draft ?? {
    currentPage: Math.round(session.progress * (paperPageCount ?? 0)),
    expectedUpdate: bookUpdatedAt,
  };
  const changedPage = page.expectedUpdate !== bookUpdatedAt;
  const valid =
    !changedPage &&
    Number.isInteger(page.currentPage) &&
    page.currentPage >= 0 &&
    page.currentPage <= (paperPageCount ?? 0);
  const disabled = busy || saving;

  const finish = async () => {
    setSaving(true);
    try {
      if (beforeFinish && !(await beforeFinish())) {
        message.warning(translate('Resolve the unsaved position before finishing.'));

        return;
      }

      if (await update(id + '/finish', paperPageCount ? page : undefined)) setDraft(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button
        data-reading-timer
        icon={paused ? <PauseCircleOutlined /> : <ClockCircleOutlined />}
        title={label + ' · ' + title}
        aria-label={label + ' · ' + title + ' · ' + time}
        onClick={() => setOpen(true)}
        style={{ fontVariantNumeric: 'tabular-nums', paddingInline: 8 }}
      >
        {time}
      </Button>
      {open && (
        <Modal
          title={title}
          open
          width={420}
          footer={null}
          onCancel={() => {
            setDraft(null);
            setOpen(false);
          }}
        >
          <Space direction="vertical" size="middle">
            <strong>
              {label} · {time}
            </strong>
            {paperPageCount && (
              <label>
                {translate('Current page')}
                <Input
                  aria-label={translate('Current page')}
                  type="number"
                  min={0}
                  max={paperPageCount}
                  step={1}
                  value={Number.isNaN(page.currentPage) ? '' : page.currentPage}
                  suffix={'/ ' + paperPageCount}
                  disabled={disabled}
                  onChange={(event) =>
                    setDraft({ ...page, currentPage: event.target.valueAsNumber })
                  }
                />
              </label>
            )}
            {changedPage && paperPageCount && (
              <div role="alert">
                {translate('Saved page changed')} · {Math.round(session.progress * paperPageCount)}
                <Space wrap>
                  <Button disabled={disabled} onClick={() => setDraft(null)}>
                    {translate('Use saved page')}
                  </Button>
                  <Button
                    disabled={disabled}
                    onClick={() => setDraft({ ...page, expectedUpdate: bookUpdatedAt })}
                  >
                    {translate('Keep my page')}
                  </Button>
                </Space>
              </div>
            )}
            <Space wrap>
              <Button
                disabled={disabled}
                onClick={() => update(id + (paused ? '/resume' : '/pause'))}
              >
                {translate(paused ? 'Resume' : 'Pause')}
              </Button>
              <Button type="primary" disabled={disabled || !valid} onClick={finish}>
                {translate('Finish session')}
              </Button>
              <Popconfirm
                title={translate('Discard this session without saving the time?')}
                okText={translate('Discard session')}
                cancelText={translate('Cancel')}
                onConfirm={() => update(id + '/cancel')}
              >
                <Button danger type="text" disabled={disabled}>
                  {translate('Discard session')}
                </Button>
              </Popconfirm>
            </Space>
          </Space>
        </Modal>
      )}
    </>
  );
}
