// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';
import { afterEach, expect, it, vi } from 'vitest';
import { type Diary, saveGoals } from './api';
import Goals from './Goals';

vi.mock('./api', () => ({ saveGoals: vi.fn() }));

const goals = { pages: null, minutes: null, days: null, books: null, timeZone: '' };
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
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

it('starts with just five editable minutes in the browser time zone and retains a failed draft', async () => {
  vi.mocked(saveGoals).mockRejectedValueOnce(new Error('server details')).mockResolvedValueOnce();
  render(<Goals diary={diary} refresh={refresh} />);
  expect(screen.getByText(/5 минут в день/)).toBeTruthy();
  click('Выбрать цель');
  expect(screen.getByText(/EPUB/)).toBeTruthy();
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
    ...goals,
    minutes: 8,
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
});

it('checks each enabled target and can turn them all off without losing the time zone', async () => {
  const initial = { ...goals, pages: 10, timeZone: 'Europe/Minsk' };
  render(<Goals diary={{ ...diary, goals: initial }} refresh={refresh} />);
  click('Изменить цели');
  const save = screen.getByRole('button', { name: 'Сохранить' });
  for (const [name, invalid] of [
    ['Страниц в день', '10001'],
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
  await waitFor(() =>
    expect(saveGoals).toHaveBeenCalledWith({ ...goals, timeZone: 'Europe/Minsk' }),
  );
});

it('saves all four upper bounds together with the chosen time zone', async () => {
  const initial = { pages: 5, minutes: 5, days: 2, books: 2, timeZone: 'Europe/Minsk' };
  render(<Goals diary={{ ...diary, goals: initial }} refresh={refresh} />);
  click('Изменить цели');
  const zone = screen.getByRole('combobox', { name: 'Часовой пояс чтения' });
  fireEvent.change(zone, { target: { value: 'UTC' } });
  fireEvent.keyDown(zone, { key: 'Enter', keyCode: 13 });
  const values = { pages: 10000, minutes: 1440, days: 7, books: 10000 };
  screen.getAllByRole('spinbutton').forEach((field, i) => {
    fireEvent.change(field, { target: { value: String(Object.values(values)[i]) } });
  });
  click('Сохранить');
  await waitFor(() => expect(saveGoals).toHaveBeenCalledWith({ ...values, timeZone: 'UTC' }));
});

it('shows precise progress and celebrates a newly crossed target only once', () => {
  const success = vi.spyOn(message, 'success').mockImplementation(vi.fn());
  const reading = { ...diary, goals: { ...goals, pages: 10, books: 2 } };
  const { rerender } = render(<Goals diary={reading} refresh={refresh} />);
  expect(
    screen.getByRole('progressbar', { name: 'Страниц в день' }).getAttribute('aria-valuenow'),
  ).toBe('90');
  expect(screen.getByText(/Ещё 1 страница/)).toBeTruthy();
  expect(screen.getByText(/Следующий рубеж · 3 дня/)).toBeTruthy();
  expect(screen.getByText(/Рекорд · 7 дней/)).toBeTruthy();
  expect(success).not.toHaveBeenCalled();
  rerender(<Goals diary={{ ...reading, pages: 11, streak: 3 }} refresh={refresh} />);
  expect(screen.getByText(/Следующий рубеж · 7 дней/)).toBeTruthy();
  expect(
    screen.getByRole('progressbar', { name: 'Страниц в день' }).getAttribute('aria-valuenow'),
  ).toBe('100');
  expect(screen.getAllByText(/Цель выполнена!/)).toHaveLength(2);
  rerender(<Goals diary={{ ...reading, pages: 12 }} refresh={refresh} />);
  expect(success).toHaveBeenCalledOnce();
  expect(success).toHaveBeenCalledWith(expect.stringContaining('Страниц в день'));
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

it('connects small steps to the next badge and celebrates a milestone without pressure', () => {
  const { rerender } = render(
    <Goals diary={{ ...diary, streak: 2, record: 2 }} refresh={refresh} />,
  );
  expect(screen.getByText(/До рубежа «Первая искра» ещё 1 день/)).toBeTruthy();
  rerender(<Goals diary={{ ...diary, streak: 3, record: 3 }} refresh={refresh} />);
  expect(screen.getByText(/Вы достигли рубежа «Первая искра»/)).toBeTruthy();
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
