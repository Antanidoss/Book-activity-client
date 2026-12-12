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
          Close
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
    name: badge.title.en,
    description: badge.description.en,
  }) as HTMLButtonElement;

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  localStorage.clear();
  document.documentElement.lang = 'en';
});

it('shows the four featured pins in server order, its overflow, and localized badge details to visitors', async () => {
  api.get.mockResolvedValue({ data: collection });
  localStorage.setItem('language', 'ru');
  render(
    <LanguageProvider>
      <ProfileAchievements userId="other" isOwner={false} />
    </LanguageProvider>,
  );
  await screen.findByRole('button', { name: d.title.ru });
  expect(api.get).toHaveBeenCalledWith('/api/achievements/other');
  const buttons = screen.getAllByRole('button');
  expect(buttons.slice(0, 4).map((button) => button.getAttribute('aria-label'))).toEqual(
    [d, c, b, a].map((badge) => badge.title.ru),
  );
  click(d.title.ru);
  expect(screen.getByRole('dialog', { name: d.title.ru })).toBeTruthy();
  expect(dialog().getByText(d.description.ru)).toBeTruthy();
  click('Close');
  click('Другие достижения (+1)');
  expect(dialog().getByText(e.description.ru)).toBeTruthy();
  expect(dialog().queryByText(locked.title.ru)).toBeNull();
  expect(dialog().queryByText('Выбрать значки для профиля')).toBeNull();
});

it('lets a new owner discover locked goals without editing an empty collection', async () => {
  api.get.mockResolvedValue({ data: { earnedIds: [], featuredIds: [] } });
  render(<ProfileAchievements userId="me" isOwner />);
  fireEvent.click(await screen.findByRole('button', { name: 'View achievements' }));
  expect(dialog().getByText(a.description.en)).toBeTruthy();
  expect(dialog().queryByText('Choose featured badges')).toBeNull();
  click('Earned · 0');
  expect(dialog().getByText('No badges earned yet.')).toBeTruthy();
});

it('saves ordered selections of up to four earned badges and retains the draft for a retry', async () => {
  api.get.mockResolvedValue({ data: collection });
  api.put
    .mockRejectedValueOnce(new Error('private server diagnostics'))
    .mockImplementation(async (_url, body) => ({ data: { earnedIds, featuredIds: body.ids } }));
  render(<ProfileAchievements userId="owner" isOwner />);
  fireEvent.click(await screen.findByRole('button', { name: 'More achievements (+1)' }));
  click('Choose featured badges');
  expect(select(e).disabled).toBe(true);
  expect(dialog().queryByText(locked.title.en)).toBeNull();
  const unpin = dialog().getByRole('button', { name: `Remove from profile · ${c.title.en}` });
  fireEvent.click(within(unpin).getByText('×'));
  fireEvent.click(select(b));
  fireEvent.click(select(e));
  click('Save');
  expect(await screen.findByRole('alert')).toHaveProperty(
    'textContent',
    'Could not save your badges. Try again.',
  );
  expect(api.put).toHaveBeenCalledWith('/api/achievements/featured', { ids: [d.id, a.id, e.id] });
  expect(screen.queryByText('private server diagnostics')).toBeNull();
  click('Save');
  await screen.findByRole('button', { name: 'More achievements (+2)' });
  expect(screen.queryByRole('dialog')).toBeNull();
  click('More achievements (+2)');
  click('Choose featured badges');
  for (const badge of [d, a, e]) fireEvent.click(select(badge));
  click('Save');
  await screen.findByRole('button', { name: 'More achievements (+5)' });
  expect(api.put).toHaveBeenLastCalledWith('/api/achievements/featured', { ids: [] });
});

it('keeps unsaved changes out of the profile when the owner cancels', async () => {
  api.get.mockResolvedValue({ data: collection });
  render(<ProfileAchievements userId="owner" isOwner />);
  fireEvent.click(await screen.findByRole('button', { name: 'More achievements (+1)' }));
  click('Choose featured badges');
  fireEvent.click(select(d));
  click('Cancel');
  click('Choose featured badges');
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
  expect(screen.getByRole('status').textContent).toContain('Loading achievements');
  await screen.findByRole('alert');
  click('Retry');
  view.rerender(<ProfileAchievements key="new" userId="new" isOwner={false} />);
  await screen.findByRole('button', { name: e.title.en });
  await act(async () => complete({ data: collection }));
  expect(screen.queryByRole('button', { name: d.title.en })).toBeNull();
  expect(screen.getByRole('button', { name: e.title.en })).toBeTruthy();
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
  fireEvent.click(await screen.findByRole('button', { name: 'More achievements (+1)' }));
  click('Choose featured badges');
  fireEvent.click(select(d));
  click('Save');
  click('Save');
  expect(api.put).toHaveBeenCalledTimes(1);
  expect(select(a).disabled).toBe(true);
  advanceSessionGeneration();
  await act(async () => complete({ data: { earnedIds, featuredIds: [] } }));
  click('Close');
  expect(screen.getByRole('button', { name: d.title.en })).toBeTruthy();
});
