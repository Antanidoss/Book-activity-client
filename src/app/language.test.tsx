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
