import translations from './translations.json';
import React from 'react';

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  document.documentElement.lang = 'ru';

  return <>{children}</>;
};

const russianPlural = new Intl.PluralRules('ru');

function countUnit(count: number, forms: string[]) {
  const plural = russianPlural.select(count);

  return forms[plural === 'one' ? 0 : plural === 'few' ? 1 : 2];
}

export const ratingUnit = (count: number) => countUnit(count, ['оценка', 'оценки', 'оценок']);

function formatCount(count: number, forms: string[]) {
  return `${count} ${countUnit(count, forms)}`;
}

export const formatFollowCount = (count: number, kind: 'followers' | 'following') =>
  formatCount(
    count,
    kind === 'followers'
      ? ['подписчик', 'подписчика', 'подписчиков']
      : ['подписка', 'подписки', 'подписок'],
  );

const readingUnits = {
  minutes: ['минута', 'минуты', 'минут'],
  days: ['день', 'дня', 'дней'],
  books: ['книга', 'книги', 'книг'],
};

export const formatReaderCount = (count: number, kind: 'common' | 'ratings' | 'reviews') =>
  formatCount(
    count,
    {
      common: ['общая книга', 'общие книги', 'общих книг'],
      ratings: ['похожая оценка', 'похожие оценки', 'похожих оценок'],
      reviews: ['отзыв', 'отзыва', 'отзывов'],
    }[kind],
  );

export const formatBookCount = (count: number) => formatCount(count, readingUnits.books);

export const formatNewStoryCount = (count: number) =>
  formatCount(count, ['новая история', 'новые истории', 'новых историй']);

const cardUnits = {
  days: readingUnits.days,
  pages: ['страница', 'страницы', 'страниц'],
  completed: ['книга прочитана', 'книги прочитаны', 'книг прочитано'],
};

export const readingUnit = (count: number, unit: keyof typeof cardUnits) =>
  countUnit(count, cardUnits[unit]);

export const formatGoalCount = (count: number, unit: keyof typeof readingUnits) =>
  formatCount(count, readingUnits[unit]);

export function formatMonthlyBooks(books: number) {
  const average = books / 12;

  return Number.isInteger(average)
    ? formatBookCount(average)
    : `${average.toLocaleString('ru', { maximumFractionDigits: 2 })} книги`;
}

export const formatGoalRemaining = (count: number, unit: keyof typeof readingUnits) =>
  `Ещё ${formatGoalCount(count, unit)}`;

export const translate = (text: string, key = text): string =>
  (translations as Record<string, string>)[key] ?? text;

type SocialNotification = {
  kind: string;
  name: string;
  text?: string;
  postId?: string;
  commentId?: string;
};

const parseSocialNotification = (text: string): SocialNotification | undefined => {
  if (!text.startsWith('social:')) return undefined;
  try {
    const value = JSON.parse(text.slice(7));
    if (typeof value.name === 'string' && typeof value.kind === 'string') return value;
  } catch {
    // Older or malformed notifications remain readable as stored.
  }

  return undefined;
};

const validId = (id: unknown) =>
  typeof id === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);

const parseBookRequestNotice = (
  text: string,
): { bookId: string; title: string; alreadyAdded: boolean } | undefined => {
  const prefix = 'book-request:';
  if (!text.startsWith(prefix)) return undefined;
  try {
    const value = JSON.parse(text.slice(prefix.length));
    if (
      validId(value?.bookId) &&
      typeof value.title === 'string' &&
      typeof value.alreadyAdded === 'boolean'
    )
      return value;
  } catch {
    // Ignore malformed notification data.
  }

  return undefined;
};

type FormattedNotification = {
  name?: string;
  action: string;
  text?: string;
  kind: 'follow' | 'comment' | 'like' | 'book' | 'other';
  href?: string;
};

const socialActions = {
  reply: 'Ответ на ваш комментарий',
  postComment: 'Комментарий к вашему посту',
  postLike: 'Лайк на ваш пост',
  commentLike: 'Лайк на ваш комментарий',
  quoteLike: 'Лайк на вашу цитату',
};

export function formatNotification(text: string): FormattedNotification {
  const request = parseBookRequestNotice(text);
  if (request) {
    return {
      kind: 'book',
      href: `/book?bookId=${request.bookId}`,
      action: request.alreadyAdded
        ? `Книга «${request.title}» из вашей заявки уже есть в библиотеке.`
        : `По вашей заявке в библиотеку добавлена книга «${request.title}».`,
    };
  }

  const social = parseSocialNotification(text);
  if (social && Object.hasOwn(socialActions, social.kind)) {
    const { name, kind, postId, commentId } = social;
    const comment = validId(commentId) ? '?comment=' + commentId : '';

    return {
      name,
      action: socialActions[kind as keyof typeof socialActions],
      kind: kind.endsWith('Like') ? 'like' : 'comment',
      text: typeof social.text === 'string' ? social.text : undefined,
      href: validId(postId) ? '/post/' + postId + comment : undefined,
    };
  }

  const subscribed = text.match(/^(.*) has subscribed to you$/s);
  if (subscribed)
    return { name: subscribed[1], action: 'Теперь среди ваших подписчиков', kind: 'follow' };
  const book = text.match(/^(.*) has made the book id "(.*)" active$/s);
  if (book)
    return {
      name: book[1],
      action: 'Новая книга на полке',
      kind: 'book',
      href: validId(book[2]) ? '/book?bookId=' + book[2] : undefined,
    };

  return { action: text, kind: 'other' };
}
