// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { LanguageProvider } from 'app/language';
import { advanceSessionGeneration } from '../../../session';
import catalogue from '../../../data/achievements.json';
import ProfileAchievements from './ProfileAchievements';

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock('api/instanceAxios', () => ({ instanceAxios: api }));
vi.mock('antd', () => ({
  Button: ({ children, loading, disabled, onClick }: any) => (
    <button disabled={loading || disabled} onClick={onClick}>
      {children}
    </button>
  ),
  Modal: ({ open, title, footer, children, onCancel, closable }: any) =>
    open && (
      <div role="dialog" aria-label={title}>
        {children}
        {footer}
        <button onClick={onCancel} disabled={!closable}>
          Закрыть
        </button>
      </div>
    ),
}));

const [a, b, c, d, e, locked] = catalogue;
const earnedIds = [a, b, c, d, e].map((badge) => badge.id);
const collection = { earnedIds, featuredIds: [d.id, c.id, b.id, a.id] };
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const dialog = () => within(screen.getByRole('dialog'));
const select = (badge: typeof a) =>
  dialog().getByRole('button', {
    name: badge.title,
    description: badge.description,
  }) as HTMLButtonElement;

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  localStorage.clear();
  document.documentElement.lang = 'ru';
});

it('shows the four featured pins in server order, its overflow, and localized badge details to visitors', async () => {
  api.get.mockResolvedValue({ data: collection });
  localStorage.setItem('language', 'ru');
  render(
    <LanguageProvider>
      <ProfileAchievements userId="other" isOwner={false} />
    </LanguageProvider>,
  );
  await screen.findByRole('button', { name: d.title });
  expect(api.get).toHaveBeenCalledWith('/api/achievements/other');
  const buttons = screen.getAllByRole('button');
  expect(buttons.slice(0, 4).map((button) => button.getAttribute('aria-label'))).toEqual(
    [d, c, b, a].map((badge) => badge.title),
  );
  click(d.title);
  expect(screen.getByRole('dialog', { name: d.title })).toBeTruthy();
  expect(dialog().getByText(d.description)).toBeTruthy();
  click('Закрыть');
  click('Другие достижения (+1)');
  expect(dialog().getByText(e.description)).toBeTruthy();
  expect(dialog().queryByText(locked.title)).toBeNull();
  expect(dialog().queryByText('Выбрать значки для профиля')).toBeNull();
});

it('lets a new owner discover locked goals without editing an empty collection', async () => {
  api.get.mockResolvedValue({ data: { earnedIds: [], featuredIds: [] } });
  render(<ProfileAchievements userId="me" isOwner />);
  fireEvent.click(await screen.findByRole('button', { name: 'Открыть коллекцию достижений' }));
  expect(dialog().getByText(a.description)).toBeTruthy();
  expect(dialog().queryByText('Выбрать значки для профиля')).toBeNull();
  click('Получено · 0');
  expect(dialog().getByText('Пока нет полученных значков.')).toBeTruthy();
});

it('refreshes owner badges after a timer finishes in the open profile', async () => {
  api.get
    .mockResolvedValueOnce({ data: { earnedIds: [], featuredIds: [] } })
    .mockResolvedValueOnce({
      data: { earnedIds: ['daily-goal-7'], featuredIds: ['daily-goal-7'] },
    });
  render(<ProfileAchievements userId="owner" isOwner />);
  await screen.findByRole('button', { name: 'Открыть коллекцию достижений' });
  fireEvent(window, new Event('reading-updated'));
  expect(await screen.findByRole('button', { name: 'Первые шаги' })).toBeTruthy();
});

it.each([
  ['streak-3', 'streak-7'],
  ['daily-goal-7', 'daily-goal-30'],
])('lets the owner feature %s while %s is still locked', async (earned, locked) => {
  const badge = catalogue.find(({ id }) => id === earned)!;
  const next = catalogue.find(({ id }) => id === locked)!;
  const earnedIds = [badge.id];
  api.get.mockResolvedValue({ data: { earnedIds, featuredIds: [] } });
  api.put.mockResolvedValue({ data: { earnedIds, featuredIds: earnedIds } });
  render(<ProfileAchievements userId="owner" isOwner />);
  fireEvent.click(await screen.findByRole('button', { name: 'Другие достижения (+1)' }));
  click(`Не получено · ${catalogue.length - 1}`);
  expect(dialog().getByText(next.description)).toBeTruthy();
  expect(dialog().queryByText(badge.title)).toBeNull();
  click('Выбрать значки для профиля');
  expect(dialog().queryByText(next.title)).toBeNull();
  fireEvent.click(select(badge));
  click('Сохранить');
  await screen.findByRole('button', { name: badge.title });
  expect(api.put).toHaveBeenCalledWith('/api/achievements/featured', { ids: earnedIds });
});

it('saves ordered selections of up to four earned badges and retains the draft for a retry', async () => {
  api.get.mockResolvedValue({ data: collection });
  api.put
    .mockRejectedValueOnce(new Error('private server diagnostics'))
    .mockImplementation(async (_url, body) => ({ data: { earnedIds, featuredIds: body.ids } }));
  render(<ProfileAchievements userId="owner" isOwner />);
  fireEvent.click(await screen.findByRole('button', { name: 'Другие достижения (+1)' }));
  click('Выбрать значки для профиля');
  expect(select(e).disabled).toBe(true);
  expect(dialog().queryByText(locked.title)).toBeNull();
  const unpin = dialog().getByRole('button', { name: `Убрать из профиля · ${c.title}` });
  fireEvent.click(within(unpin).getByText('×'));
  fireEvent.click(select(b));
  fireEvent.click(select(e));
  click('Сохранить');
  expect(await screen.findByRole('alert')).toHaveProperty(
    'textContent',
    'Не удалось сохранить значки. Попробуйте ещё раз.',
  );
  expect(api.put).toHaveBeenCalledWith('/api/achievements/featured', { ids: [d.id, a.id, e.id] });
  expect(screen.queryByText('private server diagnostics')).toBeNull();
  click('Сохранить');
  await screen.findByRole('button', { name: 'Другие достижения (+2)' });
  expect(screen.queryByRole('dialog')).toBeNull();
  click('Другие достижения (+2)');
  click('Выбрать значки для профиля');
  for (const badge of [d, a, e]) fireEvent.click(select(badge));
  click('Сохранить');
  await screen.findByRole('button', { name: 'Другие достижения (+5)' });
  expect(api.put).toHaveBeenLastCalledWith('/api/achievements/featured', { ids: [] });
});

it('keeps unsaved changes out of the profile when the owner cancels', async () => {
  api.get.mockResolvedValue({ data: collection });
  render(<ProfileAchievements userId="owner" isOwner />);
  fireEvent.click(await screen.findByRole('button', { name: 'Другие достижения (+1)' }));
  click('Выбрать значки для профиля');
  fireEvent.click(select(d));
  click('Отмена');
  click('Выбрать значки для профиля');
  expect(select(d).getAttribute('aria-pressed')).toBe('true');
  expect(api.put).not.toHaveBeenCalled();
});

it('recovers from a failed load and ignores stale results after navigating to a different profile', async () => {
  let complete!: (response: unknown) => void;
  api.get
    .mockResolvedValueOnce({ data: '<html>' })
    .mockReturnValueOnce(
      new Promise((resolve) => {
        complete = resolve;
      }),
    )
    .mockResolvedValueOnce({ data: { earnedIds: [e.id], featuredIds: [e.id] } });
  const view = render(<ProfileAchievements key="old" userId="old" isOwner={false} />);
  expect(screen.getByRole('status').textContent).toContain('Загрузка достижений');
  await screen.findByRole('alert');
  click('Повторить');
  view.rerender(<ProfileAchievements key="new" userId="new" isOwner={false} />);
  await screen.findByRole('button', { name: e.title });
  await act(async () => complete({ data: collection }));
  expect(screen.queryByRole('button', { name: d.title })).toBeNull();
  expect(screen.getByRole('button', { name: e.title })).toBeTruthy();
});

it('blocks a second save in flight and ignores a response from an earlier session', async () => {
  api.get.mockResolvedValue({ data: collection });
  let complete!: (response: unknown) => void;
  api.put.mockReturnValue(
    new Promise((resolve) => {
      complete = resolve;
    }),
  );
  render(<ProfileAchievements userId="owner" isOwner />);
  fireEvent.click(await screen.findByRole('button', { name: 'Другие достижения (+1)' }));
  click('Выбрать значки для профиля');
  fireEvent.click(select(d));
  click('Сохранить');
  click('Сохранить');
  expect(api.put).toHaveBeenCalledTimes(1);
  expect(select(a).disabled).toBe(true);
  advanceSessionGeneration();
  await act(async () => complete({ data: { earnedIds, featuredIds: [] } }));
  click('Закрыть');
  expect(screen.getByRole('button', { name: d.title })).toBeTruthy();
});
