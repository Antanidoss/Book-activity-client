// @vitest-environment jsdom
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import BookListLayout from './BookListLayout';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('keeps desktop pagination below the sidebar without ResizeObserver', () => {
  let desktop = true;
  vi.stubGlobal('ResizeObserver', undefined);
  vi.stubGlobal('matchMedia', () => ({ matches: desktop }));
  const { container, getByText } = render(
    <BookListLayout list="active" pagination={<nav>Pages</nav>}>
      <article>Book</article>
    </BookListLayout>,
  );
  expect(container.lastElementChild).toBe(getByText('Pages'));
  expect(container.querySelector('[id^="yandex_rtb_"]')).toBeTruthy();
  desktop = false;
  fireEvent.resize(window);
  expect(container.querySelector('[id^="yandex_rtb_"]')).toBeNull();
});

it('hides the mobile banner while a short last page loads', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  const { container } = render(
    <BookListLayout list="catalog" loadingCards={[<div key="last" />]}>
      {Array.from({ length: 30 }, (_, index) => (
        <article key={index} />
      ))}
    </BookListLayout>,
  );
  expect(container.querySelector('[id^="yandex_rtb_"]')).toBeNull();
});

it.each([
  ['picks', 0, []],
  ['picks', 2, []],
  ['picks', 3, [1]],
  ['picks', 5, [1]],
  ['catalog', 15, []],
  ['catalog', 16, [1]],
  ['catalog', 40, [1]],
  ['active', 0, []],
  ['active', 4, []],
  ['active', 5, [2]],
  ['active', 40, [2]],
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
