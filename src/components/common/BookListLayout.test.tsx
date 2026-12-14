// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import BookListLayout from './BookListLayout';

afterEach(cleanup);

it.each([
  [0, 0],
  [1, 1],
  [2, 1],
  [3, 2],
  [20, 2],
  [21, 3],
  [30, 3],
  [31, 4],
  [40, 4],
])('provides the right number of distinct ad slots for %i books', (count, expected) => {
  const books = Array.from({ length: count }, (_, index) => (
    <article key={index}>Book {index}</article>
  ));
  for (const list of ['catalog', 'active'] as const) {
    const view = render(<BookListLayout list={list}>{books}</BookListLayout>);
    const slots = view.container.querySelectorAll('[id^="yandex_rtb_"]');
    const suffixes = list === 'catalog' ? [1, 5, 6, 7] : [2, 12];
    expect(Array.from(slots, (node) => node.id)).toEqual(
      suffixes.slice(0, expected).map((suffix) => `yandex_rtb_R-A-20647493-${suffix}`),
    );
    view.unmount();
  }
});
