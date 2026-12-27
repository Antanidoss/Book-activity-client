// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { message } from 'antd';
import { afterEach, expect, it, vi } from 'vitest';
import { type Diary, getDiary, saveGoals } from './api';
import Goals from './Goals';
import DiaryPanel from './DiaryPanel';
import { ReadingTimeZoneProvider } from './ReadingTimeZone';

vi.mock('./api', () => ({ getDiary: vi.fn(), saveGoals: vi.fn() }));

const targets = { minutes: null, days: null, books: null };
const goals = { ...targets, pages: 10, timeZone: 'Europe/Minsk' };
const diary: Diary = {
  today: '2026-12-17',
  goals,
  pages: 9,
  minutes: 4,
  days: 2,
  books: 2,
  streak: 2,
  record: 7,
  readToday: true,
  totalBooks: 12,
  totalReadings: 15,
  totalSeconds: 5400,
  sessionCount: 3,
  pagesPerHour: 21.5,
  entries: [],
};
const refresh = vi.fn();
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it('requests only totals for a profile and refreshes on changes or stale focus', async () => {
  vi.mocked(getDiary).mockResolvedValue(diary);
  render(<DiaryPanel profile />);
  await screen.findByText(/5 минут в день/);
  expect(getDiary).toHaveBeenCalledWith('summary=true');
  fireEvent.focus(window);
  expect(getDiary).toHaveBeenCalledOnce();
  fireEvent(window, new Event('reading-updated'));
  await waitFor(() => expect(getDiary).toHaveBeenCalledTimes(2));
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 30_000);
  fireEvent.focus(window);
  fireEvent.focus(window);
  await waitFor(() => expect(getDiary).toHaveBeenCalledTimes(3));
});

it('waits for page ids and ignores a late diary response after changing pages', async () => {
  const first = Promise.withResolvers<Diary>();
  const onLoad = vi.fn();
  vi.mocked(getDiary).mockReturnValueOnce(first.promise).mockResolvedValue(diary);
  const { rerender } = render(<DiaryPanel onLoad={onLoad} pending />);
  expect(getDiary).not.toHaveBeenCalled();
  rerender(<DiaryPanel onLoad={onLoad} activeBookIds={['a', 'b']} />);
  expect(getDiary).toHaveBeenCalledWith('activeBookIds=a&activeBookIds=b');
  rerender(<DiaryPanel onLoad={onLoad} activeBookIds={['c']} />);
  await waitFor(() => expect(onLoad).toHaveBeenCalledWith(diary));
  rerender(<DiaryPanel onLoad={onLoad} activeBookIds={['c']} />);
  await act(async () => first.resolve({ ...diary, days: 0 }));
  expect(getDiary).toHaveBeenCalledTimes(2);
  expect(onLoad).toHaveBeenCalledOnce();
});

it('waits for the latest device zone before loading the diary and falls back on rejection', async () => {
  const options = Intl.DateTimeFormat().resolvedOptions();
  const zone = vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions');
  zone.mockReturnValue({ ...options, timeZone: 'Europe/Minsk' });
  const first = Promise.withResolvers<Response>();
  const sync = vi.fn().mockReturnValueOnce(first.promise).mockResolvedValue({ ok: false });
  vi.stubGlobal('fetch', sync);
  vi.mocked(getDiary).mockResolvedValue(diary);
  render(
    <ReadingTimeZoneProvider>
      <DiaryPanel />
    </ReadingTimeZoneProvider>,
  );
  zone.mockReturnValue({ ...options, timeZone: 'UTC' });
  fireEvent.focus(window);
  expect(sync).toHaveBeenCalledOnce();
  expect(getDiary).not.toHaveBeenCalled();
  await act(async () => {
    first.resolve(new Response(null, { status: 204 }));
  });
  expect(sync).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.objectContaining({ body: '"UTC"' }),
  );
  expect(getDiary).toHaveBeenCalledOnce();
  expect(screen.getByText(/5 минут в день/)).toBeTruthy();
});

it('keeps the saved reading zone when device detection is unavailable', async () => {
  vi.spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').mockImplementation(() => {
    throw new Error('Unavailable');
  });
  const sync = vi.fn();
  vi.stubGlobal('fetch', sync);
  vi.mocked(getDiary).mockResolvedValue(diary);
  render(
    <ReadingTimeZoneProvider>
      <DiaryPanel />
    </ReadingTimeZoneProvider>,
  );
  expect(await screen.findByText(/5 минут в день/)).toBeTruthy();
  expect(sync).not.toHaveBeenCalled();
});

it('ignores a legacy pages-only goal and retains a failed draft', async () => {
  vi.mocked(saveGoals).mockRejectedValueOnce(new Error('server details')).mockResolvedValueOnce();
  render(<Goals diary={diary} refresh={refresh} />);
  expect(screen.getByText(/5 минут в день/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'История целей' })).toBeNull();
  click('Выбрать цель');
  expect(screen.getByText('За 365 дней · 30 ч 25 мин')).toBeTruthy();
  expect(screen.queryByText('Страниц в день')).toBeNull();
  expect(screen.queryByRole('combobox')).toBeNull();
  expect(screen.getAllByRole('checkbox')).toHaveLength(3);
  expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(1);
  const minutes = screen.getByRole('spinbutton', { name: 'Минут в день' });
  expect(minutes).toHaveProperty('value', '5');
  fireEvent.change(minutes, { target: { value: '8' } });
  click('Сохранить');
  expect(await screen.findByRole('alert')).toHaveProperty(
    'textContent',
    'Не удалось сохранить цели. Попробуйте ещё раз.',
  );
  expect(refresh).not.toHaveBeenCalled();
  expect(minutes).toHaveProperty('value', '8');
  click('Сохранить');
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(saveGoals).toHaveBeenLastCalledWith({
    ...targets,
    minutes: 8,
  });
});

it('projects valid goals as the draft changes using only a known personal pace', () => {
  render(<Goals diary={{ ...diary, booksPerHour: 0.2 }} refresh={refresh} />);
  click('Выбрать цель');
  const minutes = screen.getByRole('spinbutton', { name: 'Минут в день' });
  expect(screen.getByText('За 365 дней · 30 ч 25 мин · ≈ 6 книг в вашем темпе')).toBeTruthy();
  fireEvent.change(minutes, { target: { value: '12' } });
  expect(screen.getByText('За 365 дней · 73 ч · ≈ 15 книг в вашем темпе')).toBeTruthy();
  fireEvent.change(minutes, { target: { value: '0' } });
  expect(screen.queryByText(/За 365 дней/)).toBeNull();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Дней чтения в неделю' }));
  expect(screen.getByText('За 52 недели · 156 дней чтения')).toBeTruthy();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Разных книг за год' }));
  expect(screen.getByText('В среднем за месяц · 1 книга')).toBeTruthy();
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Разных книг за год' }), {
    target: { value: '18' },
  });
  expect(screen.getByText('В среднем за месяц · 1,5 книги')).toBeTruthy();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Разных книг за год' }));
  expect(screen.queryByText(/В среднем за месяц/)).toBeNull();
});

it('does not round a slow pace down to zero books or estimate books with a missing pace', () => {
  const { rerender } = render(<Goals diary={{ ...diary, booksPerHour: 0.01 }} refresh={refresh} />);
  click('Выбрать цель');
  expect(screen.getByText(/меньше одной книги в вашем темпе/)).toBeTruthy();
  rerender(<Goals diary={{ ...diary, booksPerHour: null }} refresh={refresh} />);
  expect(screen.getByText('За 365 дней · 30 ч 25 мин')).toBeTruthy();
});

it('compares calendar months and keeps original targets after goals are disabled in the profile', () => {
  const reading: Diary = {
    ...diary,
    today: '2027-01-11',
    streak: 0,
    goalHistory: [
      { kind: 'minutes', periodStart: '2027-01-11', target: 5 },
      { kind: 'minutes', periodStart: '2027-01-01', target: 25 },
      { kind: 'books', periodStart: '2027-01-01', target: 12 },
      { kind: 'minutes', periodStart: '2026-12-31', target: 10 },
      { kind: 'days', periodStart: '2026-12-28', target: 3 },
    ],
  };
  render(<Goals diary={reading} refresh={refresh} profile />);
  click('История целей');
  const history = within(screen.getByRole('dialog'));
  expect(history.getByText(/январь 2027.*2 дня/)).toBeTruthy();
  expect(history.getByText(/декабрь 2026.*1 день/)).toBeTruthy();
  expect(history.getByText('25 минут')).toBeTruthy();
  expect(
    history.getByText(/Следующий значок «Первые шаги».*За всё время · 3 из 7 дней/),
  ).toBeTruthy();
  expect(history.queryByText('10 минут')).toBeNull();
  click('Предыдущий месяц');
  expect(history.getByText('10 минут')).toBeTruthy();
  expect(history.getByText(/ноябрь 2026.*0 дней/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Предыдущий месяц' })).toHaveProperty('disabled', true);
  fireEvent.click(history.getByText('Недели'));
  expect(history.getByText(/28 дек.*2026.*3 янв.*2027/)).toBeTruthy();
  expect(history.getByText('3 дня')).toBeTruthy();
  fireEvent.click(history.getByText('Годы'));
  expect(history.getByText('2027')).toBeTruthy();
  expect(history.getByText('12 книг')).toBeTruthy();
});

it('shows a newly earned badge by the active goal and preserves history after a zone change', () => {
  const reading: Diary = {
    ...diary,
    today: '2027-01-01',
    goals: { ...goals, minutes: 1 },
    goalHistory: Array.from({ length: 7 }, (_, i) => ({
      kind: 'minutes',
      periodStart: new Date(Date.parse('2027-01-01') - i * 86400000).toISOString().slice(0, 10),
      target: 1,
    })),
  };
  const { rerender } = render(<Goals diary={reading} refresh={refresh} />);
  const personal = within(screen.getByRole('region', { name: 'Мои цели' }));
  expect(personal.getByText(/Получен значок «Первые шаги»!/)).toBeTruthy();
  rerender(<Goals diary={{ ...reading, today: '2026-12-31' }} refresh={refresh} />);
  click('История целей');
  click('Следующий месяц');
  expect(screen.getByText(/январь 2027.*1 день/)).toBeTruthy();
});

it('shows an empty history and advances cumulative badges independently of the streak', () => {
  const reading = (count: number): Diary => ({
    ...diary,
    goalHistory: Array.from({ length: count }, (_, i) => ({
      kind: 'minutes',
      periodStart: new Date(Date.parse(diary.today) - i * 2 * 86400000).toISOString().slice(0, 10),
      target: 5,
    })),
  });
  const { rerender } = render(<Goals diary={reading(0)} refresh={refresh} />);
  click('История целей');
  expect(screen.getByText('Пока нет выполненных целей.')).toBeTruthy();
  rerender(<Goals diary={reading(7)} refresh={refresh} />);
  expect(screen.getByText(/Новая привычка.*7 из 30 дней/)).toBeTruthy();
  rerender(<Goals diary={reading(30)} refresh={refresh} />);
  expect(screen.getByText(/Сила постоянства.*30 из 100 дней/)).toBeTruthy();
  rerender(<Goals diary={reading(100)} refresh={refresh} />);
  expect(screen.getByText(/Читатель года.*100 из 365 дней/)).toBeTruthy();
  rerender(<Goals diary={reading(366)} refresh={refresh} />);
  expect(screen.getByText(/Все значки за дневную цель получены.*366 дней/)).toBeTruthy();
});

it('checks each enabled target and can turn them all off without losing the time zone', async () => {
  const initial = { ...goals, minutes: 5 };
  render(<Goals diary={{ ...diary, goals: initial }} refresh={refresh} />);
  click('Изменить цели');
  const save = screen.getByRole('button', { name: 'Сохранить' });
  for (const [name, invalid] of [
    ['Минут в день', '1441'],
    ['Дней чтения в неделю', '8'],
    ['Разных книг за год', '0'],
  ]) {
    const checkbox = screen.getByRole('checkbox', { name });
    if (!(checkbox as HTMLInputElement).checked) fireEvent.click(checkbox);
    fireEvent.change(screen.getByRole('spinbutton', { name }), { target: { value: invalid } });
    expect(save).toHaveProperty('disabled', true);
    fireEvent.click(checkbox);
  }

  fireEvent.click(save);
  await waitFor(() => expect(saveGoals).toHaveBeenCalledWith(targets));
});

it('saves only the three current targets even if the device zone changed during editing', async () => {
  const initial = { ...goals, minutes: 5, days: 2, books: 2 };
  const { rerender } = render(<Goals diary={{ ...diary, goals: initial }} refresh={refresh} />);
  click('Изменить цели');
  rerender(
    <Goals diary={{ ...diary, goals: { ...initial, timeZone: 'UTC' } }} refresh={refresh} />,
  );
  const values = { minutes: 1440, days: 7, books: 10000 };
  screen.getAllByRole('spinbutton').forEach((field, i) => {
    fireEvent.change(field, { target: { value: String(Object.values(values)[i]) } });
  });
  click('Сохранить');
  await waitFor(() => expect(saveGoals).toHaveBeenCalledWith(values));
});

it('shows precise progress and celebrates a newly crossed target only once', () => {
  const success = vi.spyOn(message, 'success').mockImplementation(vi.fn());
  const reading = { ...diary, goals: { ...goals, minutes: 5, books: 2 } };
  const { rerender } = render(<Goals diary={reading} refresh={refresh} />);
  expect(
    screen.getByRole('progressbar', { name: 'Минут в день' }).getAttribute('aria-valuenow'),
  ).toBe('80');
  expect(screen.getByText(/Ещё 1 минута/)).toBeTruthy();
  expect(screen.getByText(/Читать 3 дня подряд/)).toBeTruthy();
  expect(screen.getByText(/Рекорд · 7 дней/)).toBeTruthy();
  expect(success).not.toHaveBeenCalled();
  rerender(<Goals diary={{ ...reading, minutes: 6, streak: 3 }} refresh={refresh} />);
  expect(screen.getByText(/Следующий рубеж · 7 дней/)).toBeTruthy();
  expect(
    screen.getByRole('progressbar', { name: 'Минут в день' }).getAttribute('aria-valuenow'),
  ).toBe('100');
  expect(screen.getAllByText(/Цель выполнена!/)).toHaveLength(2);
  rerender(<Goals diary={{ ...reading, minutes: 7 }} refresh={refresh} />);
  expect(success).toHaveBeenCalledOnce();
  expect(success).toHaveBeenCalledWith(expect.stringContaining('Минут в день'));
});

it('advances the milestone and celebrates a full year without inventing another target', () => {
  const { rerender } = render(<Goals diary={{ ...diary, streak: 7 }} refresh={refresh} />);
  expect(screen.getByText(/Следующий рубеж · 30 дней/)).toBeTruthy();
  rerender(<Goals diary={{ ...diary, streak: 30, record: 30 }} refresh={refresh} />);
  expect(screen.getByText(/Следующий рубеж · 100 дней/)).toBeTruthy();
  rerender(<Goals diary={{ ...diary, streak: 100, record: 100 }} refresh={refresh} />);
  expect(screen.getByText(/Следующий рубеж · 365 дней/)).toBeTruthy();
  rerender(<Goals diary={{ ...diary, streak: 365, record: 365 }} refresh={refresh} />);
  expect(screen.getByText('Целый год чтения подряд!')).toBeTruthy();
  expect(screen.queryByText(/Следующий рубеж/)).toBeNull();
  rerender(
    <Goals diary={{ ...diary, streak: 366, record: 366, readToday: false }} refresh={refresh} />,
  );
  expect(screen.getByText(/Отметьте прогресс сегодня/)).toBeTruthy();
});

it('encourages a restart and avoids an impossible weekly target on Sunday', () => {
  const sunday = {
    ...diary,
    today: '2026-12-20',
    goals: { ...goals, days: 4 },
    readToday: false,
    streak: 0,
  };
  render(<Goals diary={sunday} refresh={refresh} />);
  expect(screen.getByText(/начать новую серию/)).toBeTruthy();
  expect(screen.getByText(/В понедельник начнётся новая неделя/)).toBeTruthy();
});

it('shows private lifetime counts, average time and speed only in profile mode', () => {
  const { rerender } = render(<Goals diary={diary} refresh={refresh} />);
  expect(screen.queryByText(/Видно только вам/)).toBeNull();
  rerender(<Goals diary={diary} refresh={refresh} profile />);
  for (const value of ['12', '15', '1 ч 30 мин', '30 мин', '21,5']) {
    expect(screen.getByText(value)).toBeTruthy();
  }

  rerender(
    <Goals
      diary={{ ...diary, sessionCount: 0, totalSeconds: 0, pagesPerHour: null }}
      refresh={refresh}
      profile
    />,
  );
  expect(screen.getAllByText('—')).toHaveLength(2);
});

it('keeps streak badges separate from goals even before a goal is set', () => {
  const { rerender } = render(
    <Goals diary={{ ...diary, streak: 2, record: 2 }} refresh={refresh} />,
  );
  const personal = within(screen.getByRole('region', { name: 'Мои цели' }));
  const streak = within(screen.getByRole('region', { name: 'Достижения за серию' }));
  expect(personal.getByRole('button', { name: 'Выбрать цель' })).toBeTruthy();
  expect(personal.queryByText(/Первая искра/)).toBeNull();
  expect(streak.getByText('Значок «Первая искра»')).toBeTruthy();
  expect(streak.getByText('Читать 3 дня подряд. Ещё 1 день.')).toBeTruthy();
  rerender(<Goals diary={{ ...diary, streak: 3, record: 3 }} refresh={refresh} />);
  expect(streak.getByText('Вы достигли рубежа «Первая искра»!')).toBeTruthy();
  rerender(
    <Goals diary={{ ...diary, streak: 0, record: 0, readToday: false }} refresh={refresh} />,
  );
  expect(screen.getByText(/Начните с одной страницы/)).toBeTruthy();
});

it('shows the annual pace when the reader is ahead of schedule', () => {
  render(
    <Goals
      diary={{ ...diary, goals: { ...goals, books: 12 }, today: '2026-01-15', books: 3 }}
      refresh={refresh}
    />,
  );
  expect(screen.getByText(/Опережаете план/)).toBeTruthy();
  expect(screen.getByText(/Ещё 9 книг/)).toBeTruthy();
});
