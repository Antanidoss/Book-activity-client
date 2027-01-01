// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { StoryProvider, FeedLabel } from './StoryProvider';
import { StoryShelf, StoryArchive } from './Stories';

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

function content(enabled = true, guest = false) {
  return (
    <MemoryRouter>
      <StoryProvider enabled={enabled} guest={guest}>
        <FeedLabel />
        <StoryShelf />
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

it('only records completion on the final slide and follows the selected route', async () => {
  api.get.mockResolvedValueOnce({ data: [story] }).mockResolvedValueOnce({ data: story });
  api.post.mockResolvedValue({});
  render(content());
  fireEvent.click(await screen.findByText(story.title));
  expect(await screen.findByText('Первый слайд')).toBeTruthy();
  expect(api.post).toHaveBeenCalledWith('/api/stories/abc/events', { event: 'view' });
  expect(screen.getByLabelText('Есть новые истории')).toBeTruthy();
  fireEvent.click(screen.getByText('Дальше'));
  await waitFor(() => expect(screen.queryByLabelText('Есть новые истории')).toBeNull());
  fireEvent.click(screen.getByLabelText('Предыдущий слайд'));
  fireEvent.click(screen.getByText('Дальше'));
  fireEvent.click(screen.getByText('Посмотреть мою ДНК'));
  expect(screen.getByText('/profile#reader-dna')).toBeTruthy();
  expect(api.post.mock.calls.map((call) => call[1].event)).toEqual(['view', 'complete', 'click']);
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
  fireEvent.click(await screen.findByText('Готово'));
  expect(api.post).toHaveBeenCalledWith('/api/stories/abc/events', { event: 'complete' });
  expect(screen.queryByRole('dialog')).toBeNull();
});
