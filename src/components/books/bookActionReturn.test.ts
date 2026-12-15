// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { bookActionReturnTo, takeBookAction } from './bookActionReturn';

afterEach(() => sessionStorage.clear());

it('consumes only the action chosen in this tab for this book, once', () => {
  const url = new URL(bookActionReturnTo('first', 'wanted'), 'https://example.test');
  expect(url.pathname + url.search).toBe('/book?bookId=first');
  expect(takeBookAction('first', 'read', url.hash)).toBe(false);
  expect(takeBookAction('second', 'wanted', url.hash)).toBe(false);
  expect(takeBookAction('first', 'wanted', '#resume-unrelated')).toBe(false);
  expect(takeBookAction('first', 'wanted', url.hash)).toBe(true);
  expect(takeBookAction('first', 'wanted', url.hash)).toBe(false);
});

it('leaves shelves untouched when a reader opens a copied return link', () => {
  const url = new URL(bookActionReturnTo('first', 'wanted'), 'https://example.test');
  sessionStorage.clear();
  expect(takeBookAction('first', 'wanted', url.hash)).toBe(false);
});

it('can resume during password sign-in when the browser declines storage', () => {
  const blocked = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('blocked');
  });
  try {
    const url = new URL(bookActionReturnTo('paper', 'read'), 'https://example.test');
    expect(takeBookAction('paper', 'read', url.hash)).toBe(true);
    expect(takeBookAction('paper', 'read', url.hash)).toBe(false);
  } finally {
    blocked.mockRestore();
  }
});
