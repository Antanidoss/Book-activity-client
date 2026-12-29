import {
  CheckCircleFilled,
  EditOutlined,
  FireFilled,
  HistoryOutlined,
  TrophyOutlined,
} from '@ant-design/icons';
import { Button, Checkbox, Input, Modal, Progress, message } from 'antd';
import catalogue from '../../data/achievements.json';
import { formatBookCount, formatGoalRemaining, formatMonthlyBooks, translate } from 'app/language';
import { useEffect, useRef, useState } from 'react';
import { getSessionGeneration } from '../../session';
import { type Diary, type GoalsInput, saveGoals } from './api';
import GoalHistory, { DailyGoalBadge } from './GoalHistory';
import styles from './goals.module.css';

const milestones = catalogue
  .filter((badge) => badge.id.startsWith('streak-'))
  .map((badge) => ({ ...badge, threshold: Number(badge.id.slice(7)) }));

function annualPace(today: string, books: number, goal: number) {
  const year = new Date(today).getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  const elapsed = Date.parse(today) + 86400000 - start;
  const expected = Math.floor((goal * elapsed) / (Date.UTC(year + 1, 0, 1) - start));

  return books > expected ? translate('Ahead of schedule') : '';
}

const targets = [
  { key: 'minutes', label: 'Minutes per day', max: 1440, start: 5 },
  { key: 'days', label: 'Reading days per week', max: 7, start: 3 },
  { key: 'books', label: 'Different books per year', max: 10000, start: 12 },
] as const;

const days = new Intl.NumberFormat('ru', { style: 'unit', unit: 'day', unitDisplay: 'long' });

function duration(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const units = [
    [hours, 'hour'],
    [minutes, 'minute'],
    [seconds % 60, 'second'],
  ] as const;

  return units
    .filter(([value, unit]) => value || (!seconds && unit === 'minute'))
    .map(([value, unit]) => value.toLocaleString('ru', { style: 'unit', unit }))
    .join(' ');
}

function forecast(kind: keyof GoalsInput, value: number, booksPerHour: Diary['booksPerHour']) {
  if (kind === 'days')
    return `${translate('In 52 weeks')} · ${days.format(value * 52)} ${translate('of reading')}`;
  if (kind === 'books') return `${translate('Monthly average')} · ${formatMonthlyBooks(value)}`;

  const minutes = value * 365;
  const time = `${translate('In 365 days')} · ${duration(minutes * 60)}`;
  if (!booksPerHour || booksPerHour <= 0) return time;

  const books = (minutes / 60) * booksPerHour;
  const estimate =
    books < 1 ? translate('less than one book') : '≈ ' + formatBookCount(Math.round(books));

  return `${time} · ${estimate} ${translate('at your pace')}`;
}

function LifetimeStats({ diary }: { diary: Diary }) {
  const { totalBooks, totalReadings, totalSeconds, sessionCount, pagesPerHour } = diary;
  const stats = [
    ['Different books finished', totalBooks],
    ['Completions including rereads', totalReadings],
    ['Time spent reading', duration(totalSeconds)],
    ['Average session', sessionCount ? duration(Math.round(totalSeconds / sessionCount)) : '—'],
    ['Pages per hour', pagesPerHour?.toLocaleString('ru', { maximumFractionDigits: 1 }) ?? '—'],
  ] as const;

  return (
    <div className={styles.stats}>
      <strong>{translate('All time · Only you can see this')}</strong>
      <dl className={styles.grid}>
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{translate(label)}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function GoalEditor({
  initial,
  booksPerHour,
  close,
  refresh,
}: {
  initial: GoalsInput;
  booksPerHour: Diary['booksPerHour'];
  close: () => void;
  refresh: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const invalid = targets.filter(({ key, max }) => {
    const value = draft[key];

    return value !== null && (!Number.isInteger(value) || value < 1 || value > max);
  });

  async function save() {
    if (saving || invalid.length) return;

    const session = getSessionGeneration();
    setSaving(true);
    setError(false);
    try {
      await saveGoals(draft);
      if (session === getSessionGeneration()) {
        close();
        refresh();
      }
    } catch {
      if (session === getSessionGeneration()) setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open
      title={translate('Edit goals')}
      onCancel={close}
      closable={!saving}
      keyboard={!saving}
      maskClosable={!saving}
      cancelButtonProps={{ disabled: saving }}
      cancelText={translate('Cancel')}
      okText={translate('Save')}
      okButtonProps={{ disabled: !!invalid.length, 'aria-label': translate('Save') }}
      confirmLoading={saving}
      onOk={save}
    >
      <div className={styles.editor}>
        {targets.map((target) => {
          const { key, label, max, start } = target;
          const value = draft[key];
          const enabled = value !== null;
          const bad = invalid.includes(target);

          return (
            <div key={key}>
              <div className={styles.row}>
                <Checkbox
                  checked={enabled}
                  disabled={saving}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      [key]: event.target.checked ? (initial[key] ?? start) : null,
                    })
                  }
                >
                  {translate(label)}
                </Checkbox>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={max}
                  disabled={!enabled || saving}
                  aria-label={translate(label)}
                  aria-invalid={bad}
                  aria-describedby={enabled ? key + '-hint' : undefined}
                  status={bad ? 'error' : undefined}
                  value={value || ''}
                  onChange={(event) => setDraft({ ...draft, [key]: Number(event.target.value) })}
                />
              </div>
              {bad ? (
                <div id={key + '-hint'} className={styles.error} role="alert">
                  {translate('Choose a whole number from 1 to')} {max}
                </div>
              ) : (
                enabled && (
                  <div id={key + '-hint'} className={styles.forecast} aria-live="polite">
                    {forecast(key, value, booksPerHour)}
                  </div>
                )
              )}
            </div>
          );
        })}
        <span>
          {translate('The reader counts minutes automatically. For paper books, use the timer.')}
        </span>
        <span>
          {translate('Days start at local midnight. The week runs from Monday to Sunday.')}
        </span>
        {error && (
          <div className={styles.error} role="alert">
            {translate('Could not save your goals. Try again.')}
          </div>
        )}
      </div>
    </Modal>
  );
}

export default function Goals({
  diary,
  refresh,
  profile,
}: {
  diary: Diary;
  refresh: () => void;
  profile?: boolean;
}) {
  const GoalsHeading = profile ? 'h3' : 'h2';
  const [initial, setInitial] = useState<GoalsInput>();
  const [historyOpen, setHistoryOpen] = useState(false);
  const previous = useRef(diary);
  const { goals, streak, record, readToday, today } = diary;
  const next = milestones.find((badge) => badge.threshold > streak);
  const milestone = readToday && milestones.find((badge) => badge.threshold === streak);
  const badge = milestone || next;
  const active = targets.filter(({ key }) => goals[key] !== null);
  const weekday = new Date(today).getUTCDay() || 7;
  const daysAvailable = 7 - weekday + (readToday ? 0 : 1);

  useEffect(() => {
    const before = previous.current;
    previous.current = diary;
    if (before.today !== today || before.goals.timeZone !== goals.timeZone) return;

    const reached = targets.filter(({ key }) => {
      const goal = goals[key];

      return (
        goal !== null && before.goals[key] === goal && before[key] < goal && diary[key] >= goal
      );
    });

    if (reached.length) {
      message.success(
        translate('Goal reached!') + ' ' + reached.map(({ label }) => translate(label)).join(', '),
      );
    }
  }, [diary, goals, today]);

  function edit() {
    setInitial({
      books: goals.books,
      days: goals.days,
      minutes: active.length ? goals.minutes : 5,
    });
  }

  return (
    <div className={styles.diary}>
      <section className={styles.goals} aria-label={translate('My goals')}>
        <div className={styles.row}>
          <GoalsHeading>{translate('My goals')}</GoalsHeading>
          <div className={styles.actions}>
            {diary.goalHistory && (
              <Button
                className={styles.historyButton}
                type="text"
                icon={<HistoryOutlined aria-hidden="true" />}
                aria-label={translate('Goal history')}
                title={translate('Goal history')}
                onClick={() => setHistoryOpen(true)}
              >
                <span className={styles.historyLabel}>{translate('Goal history')}</span>
              </Button>
            )}
            <Button
              type={active.length ? 'default' : 'primary'}
              icon={<EditOutlined aria-hidden="true" />}
              onClick={edit}
            >
              {translate(active.length ? 'Edit goals' : 'Set a goal')}
            </Button>
          </div>
        </div>
        {active.length ? (
          <div className={styles.grid}>
            {active.map(({ key, label }) => {
              const goal = goals[key]!;
              const remaining = goal - diary[key];
              const done = remaining <= 0;
              const near = diary[key] > 0 && (remaining === 1 || remaining <= goal / 5);
              const missed = key === 'days' && remaining > daysAvailable;

              return (
                <div key={key} className={styles.goal}>
                  <span>{translate(label)}</span>
                  <div className={styles.count}>
                    <strong>{diary[key]}</strong> / {goal}
                    {done && <CheckCircleFilled aria-hidden="true" />}
                  </div>
                  <Progress
                    aria-label={translate(label)}
                    percent={Math.min(100, (diary[key] / goal) * 100)}
                    size="small"
                    showInfo={false}
                  />
                  <span>
                    {done ? (
                      translate('Goal reached!')
                    ) : missed ? (
                      translate('Read at your pace. A new week starts on Monday.')
                    ) : (
                      <>
                        {near && <strong>{translate('Nearly there!')} </strong>}
                        {formatGoalRemaining(remaining, key)}
                        {key === 'books' && (
                          <strong className={styles.ahead}>
                            {annualPace(today, diary.books, goal)}
                          </strong>
                        )}
                      </>
                    )}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div>{translate('Start with five minutes a day or choose your own pace.')}</div>
        )}
        {goals.minutes !== null && diary.goalHistory && (
          <DailyGoalBadge history={diary.goalHistory} today={today} />
        )}
      </section>
      <section
        className={styles.achievements}
        aria-label={translate('Reading streak achievements')}
      >
        <h3>{translate('Reading streak achievements')}</h3>
        <div className={styles.streak}>
          <strong>
            <FireFilled aria-hidden="true" /> {days.format(streak)} {translate('in a row')}
          </strong>
          <span>
            <TrophyOutlined aria-hidden="true" /> {translate('Personal best')} ·{' '}
            {days.format(record)}
          </span>
        </div>
        <div className={styles.hint} aria-live="polite">
          {badge && <img alt="" width={48} height={48} src={`/achievements/${badge.id}.webp`} />}
          <div>
            {badge && (
              <strong>
                {milestone ? translate('Milestone reached') : translate('Badge')} «{badge.title}»
                {milestone && '!'}
              </strong>
            )}
            {!next ? (
              translate('A full year of reading in a row!')
            ) : milestone ? (
              translate('Next milestone') + ' · ' + days.format(next.threshold)
            ) : (
              <>
                {next.description}
                {streak > 0 && ' ' + formatGoalRemaining(next.threshold - streak, 'days') + '.'}
              </>
            )}
            {!milestone && (
              <div>
                {translate(
                  readToday
                    ? 'Today counts toward your streak!'
                    : streak
                      ? 'Read a little today to continue your streak.'
                      : record
                        ? 'A break is fine. Read a little today to start a new streak.'
                        : 'Start with one page. Record your progress to start your streak.',
                )}
              </div>
            )}
          </div>
        </div>
      </section>
      {profile && <LifetimeStats diary={diary} />}
      {initial && (
        <GoalEditor
          initial={initial}
          booksPerHour={diary.booksPerHour}
          close={() => setInitial(undefined)}
          refresh={refresh}
        />
      )}
      {historyOpen && diary.goalHistory && (
        <GoalHistory
          today={today}
          history={diary.goalHistory}
          close={() => setHistoryOpen(false)}
        />
      )}
    </div>
  );
}
