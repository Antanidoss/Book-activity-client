// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FeedActions } from './FeedActions';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('api/instanceAxios', () => ({ instanceAxios: api }));

const post = { type: 'post', id: 'p1', userId: 'author' };
const comment = { id: 'c1', userId: 'me', userName: 'Reader', text: 'First comment' };
const commentsUrl = '/api/feed/posts/p1/comments';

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
    const reply = { ...comment, id: 'reply', parentId: comment.id, text: 'Target reply' };
    api.get.mockImplementation(async (url: string) => ({
      data: url === commentsUrl ? [comment, reply] : { count: 0, liked: false },
    }));
    openPost('/post/p1?comment=reply');
    const target = await screen.findByText(reply.text);
    expect(scrolled.some((element) => element.contains(target))).toBe(true);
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
