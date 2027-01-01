// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import StoryManager from './StoryManager';

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock('api/instanceAxios', () => ({ instanceAxios: api }));
window.matchMedia = vi
  .fn()
  .mockReturnValue({ matches: false, addListener: vi.fn(), removeListener: vi.fn() });

const path = '/api/admin/stories';
const live = {
  id: 'abc',
  title: 'ДНК читателя',
  theme: 1,
  target: 2,
  version: 5,
  startsAt: '2025-03-06T10:00:45.000Z',
  endsAt: '2099-03-13T10:00:45.000Z',
  slides: [{ title: 'Вступление', text: 'Подробности' }],
};
const row = {
  id: live.id,
  title: live.title,
  theme: 1,
  version: 5,
  startsAt: live.startsAt,
  endsAt: live.endsAt,
  slideCount: 1,
  views: 17,
  completions: 12,
  clicks: 4,
};

beforeEach(() => {
  api.get.mockImplementation(async (url: string) => ({ data: url === path ? [row] : live }));
  api.put.mockResolvedValue({ data: { version: 6 } });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }));
}

async function open(action = 'Создать историю') {
  render(<StoryManager />);
  fireEvent.click(await screen.findByRole('button', { name: action }));
  await screen.findByLabelText('Название на обложке');
}

it('shows the publication states and unique counts', async () => {
  api.get.mockResolvedValueOnce({
    data: [
      row,
      { ...row, id: 'b', startsAt: null, endsAt: null },
      { ...row, id: 'c', startsAt: '2099-03-06T10:00:45Z' },
      { ...row, id: 'd', endsAt: '2025-03-13T10:00:45Z' },
    ],
  });
  render(<StoryManager />);
  expect(await screen.findByText('В ленте')).toBeTruthy();
  expect(screen.getByText('Черновик')).toBeTruthy();
  expect(screen.getByText('Запланирована')).toBeTruthy();
  expect(screen.getByText('Завершена')).toBeTruthy();
  expect(screen.getAllByText(/Просмотры · 17.*Досмотры · 12.*Переходы · 4/)).toHaveLength(4);
});

it('serializes autosaves for an incomplete draft and uses the latest version when publishing', async () => {
  let finish!: () => void;
  api.put.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = () => resolve({ data: { version: 1 } });
      }),
  );
  await open();
  change('Название на обложке', 'А');
  change('Название на обложке', 'Новинка');
  expect(api.put).not.toHaveBeenCalled();
  await waitFor(() => expect(api.put).toHaveBeenCalledOnce(), { timeout: 2000 });
  const [url, draft] = api.put.mock.calls[0];
  expect(url).toMatch(/^\/api\/admin\/stories\/[\da-f-]{36}$/);
  expect(draft).toMatchObject({
    title: 'Новинка',
    slides: [{ title: '', text: '' }],
    version: 0,
    startsAt: null,
    endsAt: null,
  });
  change('Заголовок', 'Новое');
  change('Текст', 'Описание');
  finish();
  await waitFor(() => expect(api.put).toHaveBeenCalledTimes(2), { timeout: 2000 });
  expect(api.put).toHaveBeenLastCalledWith(
    url,
    expect.objectContaining({ version: 1, slides: [{ title: 'Новое', text: 'Описание' }] }),
    { timeout: 30000 },
  );
  await screen.findByText('Черновик сохранён');
  const before = Date.now();
  click('Опубликовать');
  await screen.findByText('В ленте');
  const published = api.put.mock.calls[2][1];
  expect(published.version).toBe(6);
  expect(Date.parse(published.startsAt)).toBeGreaterThanOrEqual(before);
  expect(Date.parse(published.endsAt) - Date.parse(published.startsAt)).toBe(7 * 86400000);
});

it('copies as a separate draft, validates all slides and schedules the reordered slides in local time', async () => {
  await open('Создать копию');
  expect(api.get).toHaveBeenCalledWith(path + '/abc');
  click('Луна');
  click('Добавить слайд');
  click('Переместить влево');
  click('Слайд 2');
  click('Опубликовать');
  expect(screen.getByLabelText<HTMLTextAreaElement>('Заголовок').value).toBe('');
  change('Заголовок', 'Первый');
  change('Текст', 'Сначала');
  fireEvent.click(screen.getByLabelText('По расписанию'));
  change('Начало', '2098-04-06T10:00');
  change('Окончание', '2098-04-06T09:00');
  click('Запланировать');
  expect(screen.getByRole('alert').textContent).toMatch(/окончани/i);
  change('Окончание', '2098-04-06T11:00');
  await waitFor(() =>
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Запланировать' }).disabled).toBe(
      false,
    ),
  );
  click('Запланировать');
  await screen.findByText('В ленте');
  const [url, body] = api.put.mock.calls.at(-1)!;
  expect(url).not.toBe(path + '/abc');
  expect(body).toMatchObject({
    title: 'ДНК читателя · копия',
    theme: 2,
    target: 2,
    startsAt: new Date(2098, 3, 6, 10).toISOString(),
    endsAt: new Date(2098, 3, 6, 11).toISOString(),
    slides: [{ title: 'Первый', text: 'Сначала' }, ...live.slides],
  });
});

it('preserves exact live dates, rejects stale writes without losing edits or showing server text', async () => {
  api.put.mockRejectedValueOnce({ response: { status: 409, data: { message: 'private detail' } } });
  await open('Редактировать');
  change('Текст', 'Правка');
  click('Сохранить изменения');
  expect((await screen.findByRole('alert')).textContent).toMatch(/изменена/);
  expect(screen.queryByText(/private detail/)).toBeNull();
  expect(screen.getByDisplayValue('Правка')).toBeTruthy();
  expect(api.put).toHaveBeenCalledWith(
    path + '/abc',
    expect.objectContaining({ startsAt: live.startsAt, endsAt: live.endsAt, version: 5 }),
    { timeout: 30000 },
  );
});

it('withdraws a published story by clearing both dates', async () => {
  await open('Редактировать');
  click('Снять с публикации');
  await screen.findByText('В ленте');
  expect(api.put).toHaveBeenCalledWith(
    path + '/abc',
    expect.objectContaining({ startsAt: null, endsAt: null, version: 5 }),
    { timeout: 30000 },
  );
});

it('keeps scheduled edits private until saved, including the original publication window', async () => {
  const startsAt = '2099-03-06T10:00:45.000Z';
  api.get
    .mockResolvedValueOnce({ data: [{ ...row, startsAt }] })
    .mockResolvedValueOnce({ data: { ...live, startsAt } });
  await open('Редактировать');
  change('Текст', 'Новая версия');
  expect(screen.getByText('Новая версия', { selector: 'p' })).toBeTruthy();
  await new Promise((resolve) => setTimeout(resolve, 750));
  expect(api.put).not.toHaveBeenCalled();
  click('Сохранить изменения');
  await waitFor(() =>
    expect(api.put).toHaveBeenCalledWith(
      path + '/abc',
      expect.objectContaining({
        startsAt,
        endsAt: live.endsAt,
        slides: [{ title: 'Вступление', text: 'Новая версия' }],
      }),
      { timeout: 30000 },
    ),
  );
});

it('keeps the configured end when rescheduling and rejects a start past the end', async () => {
  const startsAt = '2099-03-13T09:00:00.000Z';
  api.get
    .mockResolvedValueOnce({ data: [{ ...row, startsAt }] })
    .mockResolvedValueOnce({ data: { ...live, startsAt } });
  await open('Редактировать');
  change('Начало', '2099-03-15T10:00');
  click('Сохранить изменения');
  expect(screen.getByRole('alert').textContent).toMatch(/окончани/i);
  expect(api.put).not.toHaveBeenCalled();
  change('Начало', '2099-03-12T10:00');
  click('Сохранить изменения');
  await screen.findByText('В ленте');
  expect(api.put.mock.calls[0][1].endsAt).toBe(live.endsAt);
});

it('limits drafts to one through ten slides and flushes pending edits when leaving', async () => {
  await open();
  const remove = screen.getByLabelText<HTMLButtonElement>('Удалить слайд');
  const add = screen.getByLabelText<HTMLButtonElement>('Добавить слайд');
  expect(remove.disabled).toBe(true);
  for (let i = 1; i < 10; i++) fireEvent.click(add);
  expect(add.disabled).toBe(true);
  fireEvent.click(remove);
  expect(add.disabled).toBe(false);
  expect(screen.getByText('Слайд 9 из 9')).toBeTruthy();
  click('Все истории');
  await screen.findByText('В ленте');
  expect(api.put.mock.calls.at(-1)?.[1].slides).toHaveLength(9);
});

it('reopens a partially filled draft, validates missing text and retries a failed save', async () => {
  api.get
    .mockResolvedValueOnce({ data: [{ ...row, startsAt: null, endsAt: null }] })
    .mockResolvedValueOnce({
      data: { ...live, startsAt: null, endsAt: null, slides: [{ title: 'Начало', text: null }] },
    });
  api.put.mockRejectedValueOnce(new Error('private detail'));
  await open('Редактировать');
  click('Опубликовать');
  expect(screen.getByRole('alert').textContent).toMatch(/Заполните/);
  change('Текст', 'Продолжение');
  click('В черновики');
  expect((await screen.findByRole('alert')).textContent).toMatch(/Не удалось сохранить/);
  click('В черновики');
  await screen.findByText('В ленте');
  expect(api.put).toHaveBeenLastCalledWith(
    path + '/abc',
    expect.objectContaining({
      version: 5,
      startsAt: null,
      endsAt: null,
      slides: [{ title: 'Начало', text: 'Продолжение' }],
    }),
    { timeout: 30000 },
  );
});
