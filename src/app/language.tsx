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

type SocialNotification = {
  kind: string;
  name: string;
  text?: string;
  postId?: string;
  commentId?: string;
};

export const parseSocialNotification = (text: string): SocialNotification | undefined => {
  if (!text.startsWith('social:')) return undefined;
  try {
    const value = JSON.parse(text.slice(7));
    if (typeof value.name === 'string' && typeof value.kind === 'string') return value;
  } catch {
    // Older or malformed notifications remain readable as stored.
  }

  return undefined;
};

export const notificationLink = (text: string): string | undefined => {
  const value = parseSocialNotification(text);
  if (!value?.postId || !/^[a-f0-9-]{36}$/i.test(value.postId)) return undefined;
  const comment =
    value.commentId && /^[a-f0-9-]{36}$/i.test(value.commentId)
      ? '?comment=' + value.commentId
      : '';

  return '/post/' + value.postId + comment;
};

export const translateNotification = (text: string): string => {
  const social = parseSocialNotification(text);
  if (social) {
    const ru = typeof document !== 'undefined' && document.documentElement.lang === 'ru';
    const messages: Record<string, [string, string]> = {
      reply: ['replied to your comment', 'ответил(а) на ваш комментарий'],
      postComment: ['commented on your post', 'прокомментировал(а) ваш пост'],
      postLike: ['liked your post', 'оценил(а) ваш пост'],
      commentLike: ['liked your comment', 'оценил(а) ваш комментарий'],
      quoteLike: ['liked your quote', 'оценил(а) вашу цитату'],
    };
    const message = messages[social.kind];
    if (message)
      return social.name + ': ' + message[ru ? 1 : 0] + (social.text ? '\n' + social.text : '');
  }

  if (typeof document === 'undefined' || document.documentElement.lang !== 'ru') return text;
  const subscribed = text.match(/^(.*) has subscribed to you$/s);
  if (subscribed) return `${subscribed[1]}: новая подписка на вас`;
  const book = text.match(/^(.*) has made the book id "(.*)" active$/s);
  if (book) return `${book[1]}: новая книга с ID "${book[2]}"`;

  return text;
};
