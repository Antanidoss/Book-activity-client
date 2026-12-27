// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FeedActions } from './FeedActions';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('api/instanceAxios', () => ({
  instanceAxios: api,
  SERVER_ADDRESS: 'https://api.example/',
}));

const post = { type: 'post', id: 'p1', userId: 'author' };
const comment = { id: 'c1', userId: 'me', userName: 'Reader', text: 'First comment' };
const commentsUrl = '/api/feed/posts/p1/comments';
const target = '73743629-79bd-4b72-b790-9c9bdd4aa214';

function openPost(path = '/post/p1') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <FeedActions item={post} userId="me" />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it('falls back to the reader icon when a versioned avatar fails to load', async () => {
  const avatarUrl = '/api/feed/avatars/me?v=version';
  api.get.mockResolvedValue({ data: { items: [{ ...comment, avatarUrl }], totalCount: 1 } });
  render(
    <MemoryRouter>
      <FeedActions item={post} />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Комментарии' }));
  await screen.findByText(comment.text);
  const avatar = document.querySelector('.ant-comment-avatar img')!;
  expect(avatar.getAttribute('src')).toBe('https://api.example' + avatarUrl);
  fireEvent.error(avatar);
  expect(document.querySelector('.ant-comment-avatar .anticon-user')).toBeTruthy();
});

it('pages replies, keeps the full count and reuses an author avatar', async () => {
  const reply = { ...comment, id: 'reply', parentId: comment.id, text: 'Reply' };
  api.get
    .mockResolvedValueOnce({
      data: { items: [{ ...comment, avatarDataBase64: 'AQID' }, reply], totalCount: 3 },
    })
    .mockResolvedValueOnce({
      data: { items: [{ ...reply, id: 'last', text: 'Last' }], totalCount: 3 },
    });
  render(
    <MemoryRouter>
      <FeedActions item={post} />
    </MemoryRouter>,
  );
  const toggle = screen.getByRole('button', { name: 'Комментарии' });
  fireEvent.click(toggle);
  await screen.findByText('Reply');
  expect(toggle.textContent).toBe('3');
  expect(document.querySelectorAll('.ant-comment-avatar img')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Показать ещё комментарии' }));
  await screen.findByText('Last');
  expect(api.get).toHaveBeenLastCalledWith(commentsUrl, { params: { skip: 2, avatarUrls: true } });
  expect(screen.getByText(comment.text)).toBeTruthy();
  expect(screen.queryByText('Показать ещё комментарии')).toBeNull();
});

it('shows a notification target beyond the first page without downloading intervening comments', async () => {
  const focused = { ...comment, id: target, text: 'Late reply', parentId: 'unloaded' };
  api.get.mockImplementation(async (url: string) => ({
    data: url === commentsUrl ? { items: [comment], focused, totalCount: 500 } : { count: 0 },
  }));
  openPost('/post/p1?comment=' + target);
  await screen.findByText(focused.text);
  expect(api.get).toHaveBeenCalledWith(commentsUrl, {
    params: { skip: 0, focus: target, avatarUrls: true },
  });
  expect(api.get.mock.calls.filter(([url]) => url === commentsUrl)).toHaveLength(1);
  const parent = { ...comment, id: 'unloaded', parentId: comment.id, text: 'Parent' };
  api.get.mockResolvedValueOnce({ data: { items: [parent, focused], totalCount: 3 } });
  fireEvent.click(screen.getByRole('button', { name: 'Показать ещё комментарии' }));
  await screen.findByText('Parent');
  expect(screen.getAllByText(focused.text)).toHaveLength(1);
  expect(screen.getByText(focused.text).closest('.ant-comment-nested')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Свернуть ответы' }));
  expect(screen.queryByText(focused.text)).toBeNull();
});

it('ignores malformed notification ids when opening the discussion', async () => {
  api.get.mockResolvedValue({ data: { items: [comment], totalCount: 1 } });
  openPost('/post/p1?comment=abc');
  fireEvent.click(screen.getByRole('button', { name: 'Комментарии' }));
  await screen.findByText(comment.text);
  expect(api.get).toHaveBeenCalledWith(commentsUrl, { params: { skip: 0, avatarUrls: true } });
});

it('keeps loaded comments and displays a posted reply beyond the next page', async () => {
  const reply = { ...comment, id: target, text: 'My reply', parentId: comment.id };
  api.get.mockImplementation(async (url: string) => ({
    data: url === commentsUrl ? { items: [comment], totalCount: 50 } : { count: 0 },
  }));
  openPost();
  const toggle = screen.getByRole('button', { name: 'Комментарии' });
  fireEvent.click(toggle);
  fireEvent.click(await screen.findByRole('button', { name: 'Ответить' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Комментарий' }), {
    target: { value: reply.text },
  });
  api.post.mockResolvedValue({ data: { id: target } });
  api.get.mockResolvedValueOnce({
    data: { items: [{ ...comment, id: 'second', text: 'Second' }], focused: reply, totalCount: 51 },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Отправить' }));
  const rendered = await screen.findByText(reply.text, { selector: 'div' });
  expect(rendered.closest('.ant-comment-nested')).toBeTruthy();
  expect(api.get).toHaveBeenLastCalledWith(commentsUrl, {
    params: { skip: 1, focus: target, avatarUrls: true },
  });
  expect(screen.getByText(comment.text)).toBeTruthy();
  expect(toggle.textContent).toBe('51');
});

it('preserves the next comment typed while the previous one is being sent', async () => {
  let finish!: () => void;
  api.post.mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  const comments: (typeof comment)[] = [];
  api.get.mockImplementation(async (url: string) => ({
    data: url === commentsUrl ? [...comments] : { count: 0, liked: false },
  }));
  openPost();
  fireEvent.click(screen.getByRole('button', { name: 'Комментарии' }));
  const input = screen.getByRole('textbox', { name: 'Комментарий' });
  fireEvent.change(input, { target: { value: comment.text } });
  fireEvent.click(screen.getByRole('button', { name: 'Отправить' }));
  expect(api.post).toHaveBeenCalledWith(commentsUrl, { text: comment.text, parentId: null });
  fireEvent.change(input, { target: { value: 'Second comment' } });
  comments.push(comment);
  await act(async () => finish());
  expect(screen.getByText(comment.text)).toBeTruthy();
  expect(input).toHaveProperty('value', 'Second comment');
});

it('keeps a newly posted comment when the initial discussion request finishes last', async () => {
  let finishInitial!: () => void;
  const initial = new Promise<{ data: [] }>((resolve) => {
    finishInitial = () => resolve({ data: [] });
  });
  const responses = [initial, Promise.resolve({ data: [comment] })];
  api.get.mockImplementation((url: string) =>
    url === commentsUrl ? responses.shift() : Promise.resolve({ data: { count: 0, liked: false } }),
  );
  api.post.mockResolvedValue({});
  openPost();
  const toggle = screen.getByRole('button', { name: 'Комментарии' });
  fireEvent.click(toggle);
  fireEvent.change(screen.getByRole('textbox', { name: 'Комментарий' }), {
    target: { value: comment.text },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Отправить' }));
  await screen.findByText(comment.text);
  expect(toggle.textContent).toBe('1');
  await act(async () => finishInitial());
  expect(toggle.textContent).toBe('1');
  expect(screen.queryByText(comment.text)).toBeTruthy();
});

it('scrolls the comment named by a notification link into view', async () => {
  const scrolled: HTMLElement[] = [];
  const previous = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
    configurable: true,
    value: function (this: HTMLElement) {
      scrolled.push(this);
    },
  });
  try {
    const reply = { ...comment, id: target, parentId: comment.id, text: 'Target reply' };
    api.get.mockImplementation(async (url: string) => ({
      data: url === commentsUrl ? [comment, reply] : { count: 0, liked: false },
    }));
    openPost('/post/p1?comment=' + target);
    const element = await screen.findByText(reply.text);
    expect(scrolled.some((item) => item.contains(element))).toBe(true);
  } finally {
    if (previous) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', previous);
    else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
  }
});

it('keeps a confirmed comment like when the reopened discussion already includes it', async () => {
  let liked = false;
  let confirmLike!: () => void;
  api.get.mockImplementation(async (url: string) => ({
    data:
      url === commentsUrl
        ? [{ ...comment, hasLike: liked, likesCount: liked ? 1 : 0 }]
        : { count: 0, liked: false },
  }));
  api.post.mockImplementation(() => {
    liked = true;

    return new Promise<void>((resolve) => {
      confirmLike = resolve;
    });
  });
  openPost();
  const toggle = screen.getByRole('button', { name: 'Комментарии' });
  fireEvent.click(toggle);
  fireEvent.click(await screen.findByRole('button', { name: 'Лайк комментарию' }));
  expect(api.post).toHaveBeenCalledWith(commentsUrl + '/c1/like');
  fireEvent.click(toggle);
  fireEvent.click(toggle);
  const reaction = await screen.findByRole('button', { name: 'Убрать лайк с комментария' });
  expect(reaction.textContent?.trim()).toBe('1');
  await act(async () => confirmLike());
  expect(reaction.getAttribute('aria-pressed')).toBe('true');
  expect(reaction.textContent?.trim()).toBe('1');
});

it('keeps the confirmed like when an older discussion snapshot arrives last', async () => {
  let finishRead!: () => void;
  let liked = false;
  let reads = 0;
  api.get.mockImplementation(async (url: string) => {
    if (url !== commentsUrl) return { data: { count: 0, liked: false } };
    const data = [{ ...comment, hasLike: liked, likesCount: Number(liked) }];
    if (++reads === 2)
      await new Promise<void>((resolve) => {
        finishRead = resolve;
      });

    return { data };
  });
  api.post.mockImplementation(async () => {
    liked = true;
  });
  openPost();
  const toggle = screen.getByRole('button', { name: 'Комментарии' });
  fireEvent.click(toggle);
  await screen.findByText(comment.text);
  fireEvent.click(toggle);
  fireEvent.click(toggle);
  fireEvent.click(screen.getByRole('button', { name: 'Лайк комментарию' }));
  await screen.findByRole('button', { name: 'Убрать лайк с комментария' });
  await act(async () => finishRead());
  expect(
    screen.getByRole('button', { name: 'Убрать лайк с комментария' }).textContent?.trim(),
  ).toBe('1');
});
