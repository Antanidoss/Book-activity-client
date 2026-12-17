import { ClockCircleOutlined, PauseCircleOutlined } from '@ant-design/icons';
import { Button, Input, Modal, Popconfirm, Space, message } from 'antd';
import { instanceAxios } from 'api';
import { translate } from 'app/language';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';

const base = '/api/reader/timer';
const changed = 'reading-timer-changed';

type Snapshot = {
  id: string;
  version: number;
  activeBookId: string;
  title: string;
  elapsedSeconds: number;
  paused: boolean;
  startProgress: number;
  progress: number;
  paperPageCount: number | null;
  bookUpdatedAt: string;
};

type Session = Snapshot & { received: number };
type Page = { currentPage: number; expectedUpdate: string };
type TimerControls = {
  busy: boolean;
  update: (path: string, page?: Page) => Promise<boolean>;
};

const Timer = createContext<(TimerControls & { session: Session | null }) | null>(null);

function duration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const parts = [minutes % 60, seconds % 60];
  if (minutes >= 60) parts.unshift(Math.floor(minutes / 60));

  return parts.map((value) => String(value).padStart(2, '0')).join(':');
}

function summary(session: Snapshot) {
  const { elapsedSeconds, progress, startProgress, paperPageCount } = session;
  const time = translate('Reading time') + ' ' + duration(elapsedSeconds);
  const delta = (progress - startProgress) * (paperPageCount ?? 100);
  if (delta === 0) return time + ' · ' + translate('Reading progress has not changed.');
  if (delta < 0 || !elapsedSeconds) return time;
  const pace = ((delta * 3600) / elapsedSeconds).toLocaleString('ru', { maximumFractionDigits: 1 });

  return `${time} · ${translate('Pace')} ${pace} ${translate(paperPageCount ? 'pages/h' : '%/h')}`;
}

export function TimerProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>();
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const request = ++generation.current;
    try {
      const { data } = await instanceAxios.get<Snapshot>(base);
      if (generation.current === request)
        setSession(data ? { ...data, received: Date.now() } : null);
    } catch {
      if (generation.current === request) setSession((previous) => previous ?? null);
    }
  }, []);

  useEffect(() => {
    void load();
    const onStorage = (event: StorageEvent) => {
      if (event.key !== changed) return;
      void load();
      if (event.newValue?.startsWith('finish:')) window.dispatchEvent(new Event('reading-updated'));
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', load);
    window.addEventListener('paper-progress-changed', load);

    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', load);
      window.removeEventListener('paper-progress-changed', load);
    };
  }, [load]);

  const update = async (path: string, page?: Page) => {
    setBusy(true);
    try {
      const { data } = await instanceAxios.post<Snapshot>(`${base}/${path}`, null, {
        params: session ? { version: session.version, ...page } : undefined,
      });
      generation.current++;
      const finished = path.endsWith('/finish');
      setSession(!finished && data ? { ...data, received: Date.now() } : null);
      if (finished) {
        window.dispatchEvent(new Event('reading-updated'));
        message.success(summary(data));
      }

      try {
        localStorage.setItem(changed, (finished ? 'finish:' : '') + crypto.randomUUID());
      } catch {
        // Focus still refreshes the timer when storage is unavailable.
      }

      return true;
    } catch {
      await load();

      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <Timer.Provider value={session === undefined ? null : { session, busy, update }}>
      {children}
    </Timer.Provider>
  );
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
    if (!activeBookId) return null;
    const label = translate('Start reading timer');

    return (
      <Button
        title={label}
        aria-label={label}
        icon={<ClockCircleOutlined />}
        disabled={busy}
        onClick={() => update('start/' + encodeURIComponent(activeBookId))}
      >
        {beforeFinish ? null : label}
      </Button>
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
