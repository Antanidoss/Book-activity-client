import { CalendarOutlined, LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { translate } from 'app/language';
import date from 'date-and-time';
import { useState } from 'react';
import StatisticsPerDay from './StatisticsPerDay';
import styles from './MonthCalendar.module.css';

export const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const dayLabel = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'long', timeZone: 'UTC' });

type Props = {
  year: number;
  firstYear: number;
  today: Date;
  progress: Map<string, number>;
  userId?: string;
};

export default function MonthCalendar({ year, firstYear, today, progress, userId }: Props) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(() =>
    year === today.getUTCFullYear() ? today : new Date(Date.UTC(year, 11, 31)),
  );
  const y = selected.getUTCFullYear();
  const month = selected.getUTCMonth();
  const isCurrentMonth = y === today.getUTCFullYear() && month === today.getUTCMonth();
  const offset = (new Date(Date.UTC(y, month, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();

  function shiftMonth(delta: number) {
    const last = new Date(Date.UTC(y, month + delta + 1, 0)).getUTCDate();
    const next = Date.UTC(y, month + delta, Math.min(last, selected.getUTCDate()));
    setSelected(new Date(Math.min(next, today.getTime())));
  }

  return (
    <>
      <Button
        type="primary"
        icon={<CalendarOutlined aria-hidden />}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {translate('Calendar')}
      </Button>
      <StatisticsPerDay
        show={open}
        onClose={() => setOpen(false)}
        userId={userId}
        day={date.format(selected, 'MM.DD.YYYY', true)}
        calendar={
          <>
            <div className={styles.navigation}>
              <strong aria-live="polite">
                {selected.toLocaleDateString('ru-RU', { month: 'long', timeZone: 'UTC' })} {y}
              </strong>
              <Button type="link" onClick={() => setSelected(today)}>
                {translate('Today')}
              </Button>
              <Button
                type="text"
                aria-label={translate('Previous month')}
                icon={<LeftOutlined />}
                disabled={y === firstYear && month === 0}
                onClick={() => shiftMonth(-1)}
              />
              <Button
                type="text"
                aria-label={translate('Next month')}
                icon={<RightOutlined />}
                disabled={isCurrentMonth}
                onClick={() => shiftMonth(1)}
              />
            </div>
            <div className={styles.grid}>
              {weekdays.map((day) => (
                <span key={day}>{translate(day)}</span>
              ))}
              {Array.from({ length: days }, (_, index) => {
                const value = new Date(Date.UTC(y, month, index + 1));
                const key = date.format(value, 'DD-MM-YYYY', true);
                const active = (progress.get(key) ?? 0) > 0;
                const label = dayLabel.format(value);

                return (
                  <button
                    key={key}
                    type="button"
                    style={index === 0 ? { gridColumnStart: offset + 1 } : undefined}
                    aria-label={active ? `${label}, ${translate('Reading recorded')}` : label}
                    aria-pressed={index + 1 === selected.getUTCDate()}
                    aria-current={
                      isCurrentMonth && index + 1 === today.getUTCDate() ? 'date' : undefined
                    }
                    disabled={value > today}
                    onClick={() => setSelected(value)}
                  >
                    <span className={active ? styles.active : undefined}>{index + 1}</span>
                  </button>
                );
              })}
            </div>
            <div className={styles.legend}>{translate('Days with reading')}</div>
          </>
        }
      />
    </>
  );
}
