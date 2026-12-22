// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import BookListLayout from './BookListLayout';

afterEach(cleanup);

it.each([
  ['picks', 0, []],
  ['picks', 2, []],
  ['picks', 3, [1]],
  ['picks', 5, [1]],
  ['catalog', 15, []],
  ['catalog', 16, [1]],
  ['catalog', 40, [1]],
  ['active', 0, []],
  ['active', 2, [2]],
  ['active', 3, [2, 12]],
  ['active', 40, [2, 12]],
] as const)('%s with %i entries uses the expected mobile ads', (list, count, expected) => {
  const books = Array.from({ length: count }, (_, index) => (
    <article key={index}>Book {index}</article>
  ));
  const view = render(<BookListLayout list={list}>{books}</BookListLayout>);
  const slots = view.container.querySelectorAll('[id^="yandex_rtb_"]');
  expect(Array.from(slots, (node) => node.id)).toEqual(
    expected.map((suffix) => `yandex_rtb_R-A-20647493-${suffix}`),
  );
});
