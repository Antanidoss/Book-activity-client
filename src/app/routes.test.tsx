// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { preloadRoute } from './routes';

const loaded = vi.hoisted(() => vi.fn());
vi.mock('components/books/allBooks', () => {
  loaded('catalog');

  return { default: () => null };
});
vi.mock('components/reader', () => {
  loaded('reader');

  return { default: () => null };
});

it('preloads only the matched route and follows the root redirect', async () => {
  await preloadRoute('/reader/123');
  expect(loaded.mock.calls).toEqual([['reader']]);
  await preloadRoute('/');
  expect(loaded.mock.calls).toEqual([['reader'], ['catalog']]);
});
