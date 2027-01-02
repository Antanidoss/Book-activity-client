// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { formatFollowCount, LanguageProvider } from './language';

it.each([
  [1, '1 подписчик', '1 подписка'],
  [12, '12 подписчиков', '12 подписок'],
  [42, '42 подписчика', '42 подписки'],
  [128, '128 подписчиков', '128 подписок'],
] as const)(
  'uses Russian plural forms for %i profile connections',
  (count, followers, following) => {
    expect(formatFollowCount(count, 'followers')).toBe(followers);
    expect(formatFollowCount(count, 'following')).toBe(following);
  },
);

afterEach(() => {
  cleanup();
  localStorage.clear();
});
it('uses Russian even with a saved English preference', () => {
  localStorage.setItem('language', 'en');
  render(
    <LanguageProvider>
      <span>test</span>
    </LanguageProvider>,
  );
  expect(document.documentElement.lang).toBe('ru');
});

it('translates known notifications while preserving names and unknown content', async () => {
  const { translate, formatNotification } = await import('./language');
  document.documentElement.lang = 'ru';
  expect(translate('Search')).toBe('Поиск');
  expect(formatNotification('Анна has subscribed to you')).toMatchObject({
    name: 'Анна',
    action: 'Теперь среди ваших подписчиков',
    kind: 'follow',
  });
  const bookId = '11111111-1111-1111-1111-111111111111';
  expect(formatNotification(`Анна has made the book id "${bookId}" active`)).toMatchObject({
    name: 'Анна',
    kind: 'book',
    action: 'Новая книга на полке',
    href: '/book?bookId=' + bookId,
  });
  expect(formatNotification('Анна has made the book id "../bad" active').href).toBeUndefined();
  expect(formatNotification('User-written text').action).toBe('User-written text');
  document.documentElement.lang = 'en';
  expect(translate('Search')).toBe('Поиск');
});

it('uses pseudonym consistently in Russian profile messages', async () => {
  const { translate } = await import('./language');
  document.documentElement.lang = 'ru';
  expect(translate('Nickname')).toBe('Псевдоним');
  expect(translate('A unique name that others can use to find you.')).toBe(
    'Уникальное имя, по которому вас смогут найти.',
  );
  expect(translate('Search readers by name, nickname or completed book')).toBe(
    'Поиск читателей по имени, псевдониму или прочитанной книге',
  );
  expect(translate('This nickname is already taken.')).toBe('Этот псевдоним уже занят.');
  expect(
    translate('Use 3 to 40 Latin letters, numbers or underscores for your nickname.'),
  ).toContain('Псевдоним');
  document.documentElement.lang = 'ru';
});

it.each([true, false])(
  'links resolved book requests to the catalog (existing: %s)',
  async (alreadyAdded) => {
    const { formatNotification } = await import('./language');
    const bookId = '11111111-1111-1111-1111-111111111111';
    const notice = 'book-request:' + JSON.stringify({ bookId, title: 'Солярис', alreadyAdded });
    expect(formatNotification(notice).href).toBe('/book?bookId=' + bookId);
    expect(formatNotification(notice).action).toBe(
      alreadyAdded
        ? 'Книга «Солярис» из вашей заявки уже есть в библиотеке.'
        : 'По вашей заявке в библиотеку добавлена книга «Солярис».',
    );
    expect(formatNotification('book-request:{}').href).toBeUndefined();
  },
);

it('formats social notifications and links to a specific comment', async () => {
  document.documentElement.lang = 'ru';
  const { formatNotification } = await import('./language');
  const postId = '11111111-1111-1111-1111-111111111111';
  const commentId = '22222222-2222-2222-2222-222222222222';
  const notice =
    'social:' + JSON.stringify({ kind: 'reply', name: 'Анна', text: 'Привет!', postId, commentId });
  expect(formatNotification(notice)).toMatchObject({
    name: 'Анна',
    action: 'Ответ на ваш комментарий',
    text: 'Привет!',
    kind: 'comment',
  });
  expect(formatNotification(notice).href).toBe('/post/' + postId + '?comment=' + commentId);
  expect(formatNotification('social:{bad').href).toBeUndefined();
  expect(
    formatNotification(
      'social:' + JSON.stringify({ kind: 'postLike', name: 'A', postId: '../bad' }),
    ).href,
  ).toBeUndefined();
});
