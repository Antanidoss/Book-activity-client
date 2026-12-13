// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { formatFollowCount, LanguageProvider, useLanguage } from './language';

it.each([
  [1, '1 подписчик', '1 подписка'],
  [12, '12 подписчиков', '12 подписок'],
  [42, '42 подписчика', '42 подписки'],
  [128, '128 подписчиков', '128 подписок'],
] as const)(
  'uses Russian plural forms for %i profile connections',
  (count, followers, following) => {
    expect(formatFollowCount(count, 'followers', 'ru')).toBe(followers);
    expect(formatFollowCount(count, 'following', 'ru')).toBe(following);
  },
);

const Choice = () => {
  const { language, setLanguage } = useLanguage();

  return <button onClick={() => setLanguage('ru')}>{language}</button>;
};

afterEach(() => {
  cleanup();
  localStorage.clear();
});
it('saves the chosen language and restores it after remount', () => {
  const view = render(
    <LanguageProvider>
      <Choice />
    </LanguageProvider>,
  );
  fireEvent.click(screen.getByRole('button'));
  expect(document.documentElement.lang).toBe('ru');
  expect(localStorage.getItem('language')).toBe('ru');
  view.unmount();
  render(
    <LanguageProvider>
      <Choice />
    </LanguageProvider>,
  );
  expect(screen.getByRole('button').textContent).toBe('ru');
});

it('translates known notifications while preserving names and unknown content', async () => {
  const { translate, translateNotification } = await import('./language');
  document.documentElement.lang = 'ru';
  expect(translate('Search')).toBe('Поиск');
  expect(translateNotification('Анна has subscribed to you')).toBe('Анна: новая подписка на вас');
  expect(translateNotification('Анна has made the book id "123" active')).toBe(
    'Анна: новая книга с ID "123"',
  );
  expect(translateNotification('User-written text')).toBe('User-written text');
  document.documentElement.lang = 'en';
  expect(translate('Search')).toBe('Search');
});

it('uses pseudonym consistently in Russian profile messages', async () => {
  const { translate } = await import('./language');
  document.documentElement.lang = 'ru';
  expect(translate('Nickname')).toBe('Псевдоним');
  expect(translate('A unique name that others can use to find you.')).toBe(
    'Уникальное имя, по которому вас смогут найти.',
  );
  expect(translate('Search readers by name or nickname')).toBe(
    'Поиск читателей по имени или псевдониму',
  );
  expect(translate('This nickname is already taken.')).toBe('Этот псевдоним уже занят.');
  expect(
    translate('Use 3 to 40 Latin letters, numbers or underscores for your nickname.'),
  ).toContain('Псевдоним');
  document.documentElement.lang = 'en';
});

it('formats social notifications and links to a specific comment', async () => {
  document.documentElement.lang = 'ru';
  const { translateNotification, notificationLink } = await import('./language');
  const postId = '11111111-1111-1111-1111-111111111111';
  const commentId = '22222222-2222-2222-2222-222222222222';
  const notice =
    'social:' + JSON.stringify({ kind: 'reply', name: 'Анна', text: 'Привет!', postId, commentId });
  expect(translateNotification(notice)).toBe('Анна: ответил(а) на ваш комментарий\nПривет!');
  expect(notificationLink(notice)).toBe('/post/' + postId + '?comment=' + commentId);
  expect(notificationLink('social:{bad')).toBeUndefined();
  expect(
    notificationLink('social:' + JSON.stringify({ kind: 'postLike', name: 'A', postId: '../bad' })),
  ).toBeUndefined();
});
