// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { StoryProvider, FeedLabel } from './StoryProvider';
import { FeedHeader, StoryArchive } from './Stories';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('api/instanceAxios', () => ({ instanceAxios: api }));
vi.mock('antd', () => ({
  Modal: ({ children, open }: any) => (open ? <div role="dialog">{children}</div> : null),
  Button: ({ children, onClick, icon, 'aria-label': label }: any) => (
    <button aria-label={label} onClick={onClick}>
      {icon}
      {children}
    </button>
  ),
  Spin: () => null,
}));

const story = {
  id: 'abc',
  title: 'ДНК читателя',
  theme: 0,
  seen: false,
  target: 1,
  endsAt: '2100-01-01T00:00:00Z',
  slides: [
    { title: 'Почему?', text: 'Первый слайд' },
    { title: 'Ответ', text: 'Второй слайд' },
  ],
};

function Location() {
  const location = useLocation();

  return (
    <div>
      {location.pathname + location.hash}
      <span>{location.state?.returnTo}</span>
    </div>
  );
}

function content(enabled = true, guest = false, inFeed = true) {
  return (
    <MemoryRouter>
      <StoryProvider enabled={enabled} guest={guest}>
        <FeedLabel />
        {inFeed && <FeedHeader />}
        <StoryArchive />
        <Location />
      </StoryProvider>
    </MemoryRouter>
  );
}

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

it('skips requests when disabled, hides an empty shelf and refreshes on focus', async () => {
  const view = render(content(false));
  expect(api.get).not.toHaveBeenCalled();
  api.get.mockResolvedValueOnce({ data: [] }).mockResolvedValueOnce({ data: [story] });
  await act(async () => view.rerender(content()));
  expect(screen.queryByRole('region')).toBeNull();
  fireEvent.focus(window);
  expect(await screen.findByText(story.title)).toBeTruthy();
  expect(screen.getByLabelText('Есть новые истории')).toBeTruthy();
  view.rerender(content(false));
  expect(screen.queryByText(story.title)).toBeNull();
});

it('keeps an open story readable after the last cover expires', async () => {
  api.get
    .mockResolvedValueOnce({ data: [story] })
    .mockResolvedValueOnce({ data: story })
    .mockResolvedValueOnce({ data: [] });
  render(content(true, true));
  fireEvent.click(await screen.findByText(story.title));
  await screen.findByText('Первый слайд');
  fireEvent.focus(window);
  await waitFor(() => expect(screen.queryByRole('region')).toBeNull());
  fireEvent.click(screen.getByText('Дальше'));
  expect(screen.getByText('Второй слайд')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Закрыть историю'));
  expect(screen.queryByRole('dialog')).toBeNull();
});

it('keeps the visit order while viewing and puts completed stories last on return', async () => {
  const read = { ...story, id: 'read', title: 'Цитаты', seen: true };
  const other = { ...story, id: 'other', title: 'Telegram' };
  api.get
    .mockResolvedValueOnce({ data: [read, story, other] })
    .mockResolvedValueOnce({ data: story });
  const view = render(content(true, true));
  const section = within(await screen.findByRole('region', { name: 'Истории Book Activity' }));
  expect(section.getByText('2 новые истории')).toBeTruthy();
  const covers = () =>
    within(screen.getByRole('region', { name: 'Истории Book Activity' }))
      .getAllByRole('button')
      .slice(1)
      .map((el) => el.getAttribute('aria-label'));
  expect(covers()).toEqual(['Новая история — ДНК читателя', 'Новая история — Telegram', 'Цитаты']);
  fireEvent.click(section.getByText(story.title));
  fireEvent.click(await screen.findByText('Дальше'));
  expect(screen.getByLabelText('Следующая история')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Закрыть историю'));
  expect(section.getByText('1 новая история')).toBeTruthy();
  expect(covers()).toEqual(['ДНК читателя', 'Новая история — Telegram', 'Цитаты']);
  view.rerender(content(true, true, false));
  view.rerender(content(true, true));
  expect(screen.getByText('Смотреть')).toBeTruthy();
  expect(covers()).toEqual(['Новая история — Telegram', 'Цитаты', 'ДНК читателя']);
});

it('collapses on the next visit and reopens only for a newly arrived story', async () => {
  const newer = { ...story, id: 'next', title: 'Новинка' };
  api.get
    .mockResolvedValueOnce({ data: [story] })
    .mockResolvedValueOnce({ data: story })
    .mockResolvedValueOnce({ data: [newer, story] })
    .mockResolvedValueOnce({ data: [newer, story] })
    .mockResolvedValueOnce({ data: [{ ...newer, id: 'third', title: 'Ещё одна' }, story] });
  const view = render(content(true, true));
  fireEvent.click(await screen.findByText(story.title));
  fireEvent.click(await screen.findByText('Дальше'));
  fireEvent.click(screen.getByLabelText('Закрыть историю'));
  expect(screen.getByText('Ещё раз')).toBeTruthy();
  view.rerender(content(true, true, false));
  view.rerender(content(true, true));
  const toggle = screen.getByRole('button', { name: /Просмотрено/ });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  fireEvent.focus(window);
  await waitFor(() => expect(toggle.getAttribute('aria-expanded')).toBe('true'));
  fireEvent.click(toggle);
  await act(async () => {
    fireEvent.focus(window);
  });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  fireEvent.focus(window);
  await waitFor(() => expect(toggle.getAttribute('aria-expanded')).toBe('true'));
  expect(screen.getByText('Ещё одна')).toBeTruthy();
});

it('keeps guest progress local and returns to the personal destination after login', async () => {
  api.get
    .mockResolvedValueOnce({ data: [story] })
    .mockResolvedValueOnce({ data: story })
    .mockResolvedValueOnce({ data: [story] });
  const view = render(content(true, true));
  fireEvent.click(await screen.findByText(story.title));
  fireEvent.click(await screen.findByText('Дальше'));
  expect(screen.queryByLabelText('Есть новые истории')).toBeNull();
  fireEvent.click(screen.getByText('Посмотреть мою ДНК'));
  expect(screen.getByText('/login')).toBeTruthy();
  expect(screen.getByText('/profile#reader-dna')).toBeTruthy();
  expect(api.post).not.toHaveBeenCalled();
  view.rerender(content());
  expect(await screen.findByLabelText('Есть новые истории')).toBeTruthy();
});

it('can refresh after a timed-out request', async () => {
  api.get.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({ data: [story] });
  await act(async () => {
    render(content());
  });
  expect(api.get.mock.calls[0][1].timeout).toBeGreaterThan(0);
  fireEvent.focus(window);
  expect(await screen.findByText(story.title)).toBeTruthy();
});

it('keeps the viewer open for retry and only caches successful slides until refresh', async () => {
  api.get
    .mockResolvedValueOnce({ data: [story] })
    .mockRejectedValueOnce(new Error('timeout'))
    .mockResolvedValueOnce({ data: story })
    .mockResolvedValueOnce({ data: [{ ...story, title: 'Изменено' }] })
    .mockResolvedValueOnce({ data: { ...story, slides: [{ title: 'Новый слайд', text: '' }] } });
  api.post.mockResolvedValue({});
  render(content());
  fireEvent.click(await screen.findByText(story.title));
  expect(screen.getByLabelText('Загрузка истории')).toBeTruthy();
  const retry = await screen.findByText('Повторить');
  retry.focus();
  fireEvent.click(retry);
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  expect(api.post).not.toHaveBeenCalled();
  expect(await screen.findByText('Первый слайд')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Закрыть историю'));
  fireEvent.click(screen.getByText(story.title));
  expect(screen.getByText('Первый слайд')).toBeTruthy();
  expect(api.get).toHaveBeenCalledTimes(3);
  fireEvent.click(screen.getByLabelText('Закрыть историю'));
  fireEvent.focus(window);
  fireEvent.click(await screen.findByText('Изменено'));
  expect(await screen.findByText('Новый слайд')).toBeTruthy();
});

it('records one view per opening in Strict Mode, including cache hits', async () => {
  api.get.mockImplementation(async (url) => ({ data: url === '/api/stories' ? [story] : story }));
  api.post.mockResolvedValue({});
  render(<StrictMode>{content()}</StrictMode>);
  for (let i = 0; i < 2; i++) {
    fireEvent.click(await screen.findByText(story.title));
    expect(await screen.findByText('Первый слайд')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Закрыть историю'));
  }

  expect(api.post).toHaveBeenCalledTimes(2);
});

it('rechecks a shortened guest deadline from the slides before the list refreshes', async () => {
  const item = { ...story, endsAt: new Date(Date.now() + 60000).toISOString() };
  api.get
    .mockResolvedValueOnce({ data: [story] })
    .mockResolvedValueOnce({ data: item })
    .mockRejectedValueOnce(new Error('expired'));
  render(content(true, true));
  fireEvent.click(await screen.findByText(story.title));
  expect(await screen.findByText('Первый слайд')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Закрыть историю'));
  const now = vi.spyOn(Date, 'now').mockReturnValue(Date.parse(item.endsAt));
  try {
    fireEvent.click(screen.getByText(story.title));
    expect(await screen.findByText('Повторить')).toBeTruthy();
    expect(screen.queryByText('Первый слайд')).toBeNull();
  } finally {
    now.mockRestore();
  }
});

it('only records completion on the final slide and follows the selected route', async () => {
  api.get.mockResolvedValueOnce({ data: [story] }).mockResolvedValueOnce({ data: story });
  api.post.mockResolvedValue({});
  render(content());
  fireEvent.click(await screen.findByText(story.title));
  expect(await screen.findByText('Первый слайд')).toBeTruthy();
  expect(api.post).toHaveBeenCalledWith('/api/stories/abc/events', { event: 'view' });
  expect(screen.getByLabelText('Есть новые истории')).toBeTruthy();
  expect(screen.queryByLabelText('Листать назад')).toBeNull();
  fireEvent.click(screen.getByLabelText('Листать вперёд'));
  await waitFor(() => expect(screen.queryByLabelText('Есть новые истории')).toBeNull());
  expect(screen.queryByLabelText('Листать вперёд')).toBeNull();
  fireEvent.click(screen.getByLabelText('Листать назад'));
  expect(screen.getByText('Первый слайд')).toBeTruthy();
  fireEvent.click(screen.getByText('Дальше'));
  fireEvent.click(screen.getByLabelText('Предыдущий слайд'));
  fireEvent.click(screen.getByText('Дальше'));
  fireEvent.click(screen.getByText('Посмотреть мою ДНК'));
  expect(screen.getByText('/profile#reader-dna')).toBeTruthy();
  expect(api.post.mock.calls.map((call) => call[1].event)).toEqual(['view', 'complete', 'click']);
});
it('opens the next cover from the last slide without triggering the story link', async () => {
  const next = { ...story, id: 'second', title: 'Цитаты', seen: true, target: 0 };
  api.get
    .mockResolvedValueOnce({ data: [story, next] })
    .mockResolvedValueOnce({ data: story })
    .mockResolvedValueOnce({ data: next });
  api.post.mockResolvedValue({});
  render(content());
  fireEvent.click(await screen.findByText(story.title));
  const dialog = screen.getByRole('dialog');
  fireEvent.click(await screen.findByText('Дальше'));
  expect(screen.getByText('Посмотреть мою ДНК')).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Следующая история'));
  expect(await screen.findByText('Первый слайд')).toBeTruthy();
  expect(screen.getByRole('dialog')).toBe(dialog);
  expect(screen.queryByLabelText('Листать назад')).toBeNull();
  fireEvent.click(screen.getByLabelText('Листать вперёд'));
  expect(screen.queryByLabelText('Следующая история')).toBeNull();
  fireEvent.click(screen.getByText('Готово'));
  expect(api.post.mock.calls.map(([url, data]) => [url, data.event])).toEqual([
    ['/api/stories/abc/events', 'view'],
    ['/api/stories/abc/events', 'complete'],
    ['/api/stories/second/events', 'view'],
    ['/api/stories/second/events', 'complete'],
  ]);
});

it('keeps focus in the dialog if the next story disappears on refresh', async () => {
  api.get
    .mockResolvedValueOnce({ data: [story, { ...story, id: 'second', title: 'Цитаты' }] })
    .mockResolvedValueOnce({ data: story })
    .mockResolvedValueOnce({ data: [story] });
  render(content(true, true));
  fireEvent.click(await screen.findByText(story.title));
  fireEvent.click(await screen.findByText('Дальше'));
  screen.getByLabelText('Следующая история').focus();
  fireEvent.focus(window);
  await waitFor(() => expect(screen.queryByLabelText('Следующая история')).toBeNull());
  expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
});

it('uses the archive order even when the feed has no active stories', async () => {
  const first = { ...story, slides: story.slides.slice(0, 1) };
  const second = { ...story, id: 'older', title: 'Архив' };
  api.get
    .mockResolvedValueOnce({ data: [] })
    .mockResolvedValueOnce({ data: [first, second] })
    .mockResolvedValueOnce({ data: first })
    .mockResolvedValueOnce({ data: second });
  api.post.mockResolvedValue({});
  render(content());
  fireEvent.click(screen.getByText('Что нового'));
  const archive = await screen.findByRole('region', { name: 'Истории Book Activity' });
  fireEvent.click(within(archive).getByText(story.title));
  fireEvent.click(await screen.findByLabelText('Следующая история'));
  expect(await screen.findByText('Дальше')).toBeTruthy();
  expect(api.get.mock.calls.at(-1)?.[0]).toBe('/api/stories/older');
});

it('loads expired stories on demand and never counts an abandoned request', async () => {
  api.get
    .mockResolvedValueOnce({ data: [] })
    .mockResolvedValueOnce({ data: [{ ...story, seen: true }] })
    .mockResolvedValueOnce({ data: story });
  render(content());
  fireEvent.click(screen.getByText('Что нового'));
  fireEvent.click(await screen.findByText(story.title));
  expect(api.get.mock.calls[1][0]).toBe('/api/stories?archive=true');
  fireEvent.click(screen.getByLabelText('Закрыть историю'));
  await act(async () => {});
  expect(api.post).not.toHaveBeenCalled();
});
it('supports a single slide without a link', async () => {
  api.get
    .mockResolvedValueOnce({ data: [story] })
    .mockResolvedValueOnce({ data: { ...story, slides: story.slides.slice(0, 1), target: 0 } });
  api.post.mockResolvedValue({});
  render(content());
  fireEvent.click(await screen.findByText(story.title));
  const finish = await screen.findByText('Готово');
  expect(screen.queryByLabelText(/Листать/)).toBeNull();
  fireEvent.click(finish);
  expect(api.post).toHaveBeenCalledWith('/api/stories/abc/events', { event: 'complete' });
  expect(screen.queryByRole('dialog')).toBeNull();
});
