// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { LanguageProvider, useLanguage } from './language';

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
