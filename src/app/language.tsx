import translations from './translations.json';
import React from 'react';

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  document.documentElement.lang = 'ru';

  return <>{children}</>;
};

const russianPlural = new Intl.PluralRules('ru');

export const formatFollowCount = (count: number, kind: 'followers' | 'following') => {
  const forms =
    kind === 'followers'
      ? ['подписчик', 'подписчика', 'подписчиков']
      : ['подписка', 'подписки', 'подписок'];
  const plural = russianPlural.select(count);

  return `${count} ${forms[plural === 'one' ? 0 : plural === 'few' ? 1 : 2]}`;
};

export const translate = (text: string, key = text): string =>
  (translations as Record<string, string>)[key] ?? text;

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
    const messages: Record<string, string> = {
      reply: 'ответил(а) на ваш комментарий',
      postComment: 'прокомментировал(а) ваш пост',
      postLike: 'оценил(а) ваш пост',
      commentLike: 'оценил(а) ваш комментарий',
      quoteLike: 'оценил(а) вашу цитату',
    };
    const message = messages[social.kind];
    if (message) return social.name + ': ' + message + (social.text ? '\n' + social.text : '');
  }

  const subscribed = text.match(/^(.*) has subscribed to you$/s);
  if (subscribed) return `${subscribed[1]}: новая подписка на вас`;
  const book = text.match(/^(.*) has made the book id "(.*)" active$/s);
  if (book) return `${book[1]}: новая книга с ID "${book[2]}"`;

  return text;
};
