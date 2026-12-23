import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button, Modal, Segmented } from 'antd';
import { formatGoalCount, translate } from 'app/language';
import { useState } from 'react';
import catalogue from '../../data/achievements.json';
import type { GoalCompletion } from './api';
import styles from './goals.module.css';

const badges = catalogue
  .filter(({ id }) => id.startsWith('daily-goal-'))
  .map((badge) => ({ ...badge, threshold: Number(badge.id.slice('daily-goal-'.length)) }));
const dates = new Intl.DateTimeFormat('ru', { dateStyle: 'medium', timeZone: 'UTC' });
const months = new Intl.DateTimeFormat('ru', { month: 'long', year: 'numeric', timeZone: 'UTC' });

function periodLabel({ kind, periodStart }: GoalCompletion) {
  if (kind === 'books') return periodStart.slice(0, 4);
  const start = Date.parse(periodStart);

  return kind === 'days' ? dates.formatRange(start, start + 6 * 86400000) : dates.format(start);
}

function shiftMonth(month: string, offset: number) {
  const date = new Date(month + '-01');
  date.setUTCMonth(date.getUTCMonth() + offset);

  return date.toISOString().slice(0, 7);
}

export function DailyGoalBadge({ history, today }: { history: GoalCompletion[]; today?: string }) {
  const daily = history.filter(({ kind }) => kind === 'minutes');
  const total = daily.length;
  const earned =
    daily.some(({ periodStart }) => periodStart === today) &&
    badges.find((b) => b.threshold === total);
  const next = badges.find((b) => b.threshold > total);
  const badge = earned || next || badges[badges.length - 1];

  return (
    <div className={styles.hint} aria-live="polite">
      <img alt="" width={40} height={40} src={`/achievements/${badge.id}.webp`} />
      <div>
        <strong>
          {earned
            ? `${translate('Badge earned')} «${earned.title}»!`
            : next
              ? `${translate('Next badge')} «${next.title}»`
              : translate('All daily goal badges earned')}
          <br />
          {translate(today ? 'Daily goal' : 'All time')} ·{' '}
          {next && !earned
            ? `${total} ${translate('out of')} ${formatGoalCount(next.threshold, 'days')}`
            : formatGoalCount(total, 'days')}
        </strong>
        {!today && translate('Days add up even with breaks.')}
      </div>
    </div>
  );
}

export default function GoalHistory({
  history,
  today,
  close,
}: {
  history: GoalCompletion[];
  today: string;
  close: () => void;
}) {
  const [kind, setKind] = useState<GoalCompletion['kind']>('minutes');
  const current = today.slice(0, 7);
  const [month, setMonth] = useState(current);
  const previous = shiftMonth(month, -1);
  const entries = history.filter((entry) => entry.kind === kind);
  const daily = kind === 'minutes';
  const inMonth = (key: string) => entries.filter(({ periodStart }) => periodStart.startsWith(key));
  const visible = daily ? inMonth(month) : entries;
  const total = entries.length;
  const nextMonth = shiftMonth(month, 1);

  return (
    <Modal open title={translate('Goal history')} onCancel={close} footer={null}>
      <div className={styles.history}>
        <Segmented<GoalCompletion['kind']>
          block
          shape="round"
          aria-label={translate('Goal history')}
          options={[
            { value: 'minutes', label: translate('Days') },
            { value: 'days', label: translate('Weeks') },
            { value: 'books', label: translate('Years') },
          ]}
          value={kind}
          onChange={setKind}
        />
        {daily && (
          <>
            <div className={styles.months}>
              <Button
                aria-label={translate('Previous month')}
                icon={<LeftOutlined />}
                disabled={!entries.some(({ periodStart }) => periodStart < month)}
                onClick={() => setMonth(previous)}
              />
              <div aria-live="polite">
                <strong>
                  {months.format(Date.parse(month))} · {formatGoalCount(visible.length, 'days')}
                </strong>
                <div>
                  {months.format(Date.parse(previous))} ·{' '}
                  {formatGoalCount(inMonth(previous).length, 'days')}
                </div>
              </div>
              <Button
                aria-label={translate('Next month')}
                icon={<RightOutlined />}
                disabled={
                  month >= current && !entries.some(({ periodStart }) => periodStart >= nextMonth)
                }
                onClick={() => setMonth(nextMonth)}
              />
            </div>
            <DailyGoalBadge history={history} />
          </>
        )}
        {visible.length ? (
          <div>
            <strong>{translate('Completed goals')}</strong>
            <ul key={kind + month} tabIndex={0} aria-label={translate('Completed goals')}>
              {visible.map((entry) => (
                <li key={entry.periodStart} className={styles.row}>
                  <time dateTime={entry.periodStart}>{periodLabel(entry)}</time>
                  <strong>{formatGoalCount(entry.target, kind)}</strong>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div>
            {translate(daily && total ? 'No goals reached this month.' : 'No goals reached yet.')}
          </div>
        )}
      </div>
    </Modal>
  );
}
