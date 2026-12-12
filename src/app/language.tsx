import translations from './translations.json';
import React, { createContext, useContext, useEffect, useState } from 'react';

type Language = 'en' | 'ru';
const LanguageContext = createContext<{
  language: Language;
  setLanguage: (language: Language) => void;
}>({ language: 'en', setLanguage: () => {} });

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguage] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem('language') === 'ru' ? 'ru' : 'en';
      document.documentElement.lang = saved;

      return saved;
    } catch {
      return 'en';
    }
  });
  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem('language', language);
    } catch {
      /* The language remains available for this session. */
    }
  }, [language]);
  const changeLanguage = (next: Language) => {
    document.documentElement.lang = next;
    try {
      localStorage.setItem('language', next);
    } catch {
      /* Storage may be unavailable. */
    }

    setLanguage(next);
  };

  return (
    <LanguageContext.Provider value={{ language, setLanguage: changeLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
};

export const useLanguage = () => useContext(LanguageContext);

const russianPlural = new Intl.PluralRules('ru');

export const formatFollowCount = (
  count: number,
  kind: 'followers' | 'following',
  language: Language,
) => {
  if (language === 'en')
    return `${count} ${kind === 'followers' && count === 1 ? 'follower' : kind}`;
  const forms =
    kind === 'followers'
      ? ['подписчик', 'подписчика', 'подписчиков']
      : ['подписка', 'подписки', 'подписок'];
  const plural = russianPlural.select(count);

  return `${count} ${forms[plural === 'one' ? 0 : plural === 'few' ? 1 : 2]}`;
};

export const translate = (text: string, key = text): string =>
  typeof document !== 'undefined' && document.documentElement.lang === 'ru'
    ? ((translations as Record<string, string>)[key] ?? text)
    : text;

export const translateNotification = (text: string): string => {
  if (typeof document === 'undefined' || document.documentElement.lang !== 'ru') return text;
  const subscribed = text.match(/^(.*) has subscribed to you$/s);
  if (subscribed) return `${subscribed[1]}: новая подписка на вас`;
  const book = text.match(/^(.*) has made the book id "(.*)" active$/s);
  if (book) return `${book[1]}: новая книга с ID "${book[2]}"`;

  return text;
};
