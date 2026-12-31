// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { GetBooksItem } from 'query';

vi.mock('../../../activeBook/addActiveBook', () => ({
  default: ({ onAddActiveBookSuccess }: { onAddActiveBookSuccess: () => void }) => (
    <button onClick={onAddActiveBookSuccess}>Добавить в мои книги</button>
  ),
}));
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
  }));
});

import BookOfList from './index';

const book: GetBooksItem = {
  id: 'book-1',
  title: 'A very long book title that should remain available to readers',
  description: '',
  coverUrl: '/api/books/book-1/cover?v=1',
  isActiveBook: false,
  averageRating: 4.6,
  bookOpinionsCount: 128,
  bookAuthors: [
    { author: { firstName: 'Jane', surname: 'Austen' } },
    { author: { firstName: 'Charlotte', surname: 'Brontë' } },
  ],
};
const showBook = (overrides: Partial<GetBooksItem> = {}, onAdded = vi.fn()) =>
  render(
    <MemoryRouter>
      <BookOfList book={{ ...book, ...overrides }} onAdded={onAdded} />
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function deferCard() {
  let intersect!: (visible: boolean) => void;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        private callback: (entries: { target: Element; isIntersecting: boolean }[]) => void,
      ) {}
      observe(target: Element) {
        intersect = (isIntersecting) => this.callback([{ target, isIntersecting }]);
      }
      disconnect() {}
    },
  );

  return (visible: boolean) => act(() => intersect(visible));
}

it('requests a first-row thumbnail without waiting for the visibility callback', () => {
  deferCard();
  render(
    <MemoryRouter>
      <BookOfList book={book} onAdded={vi.fn()} eager />
    </MemoryRouter>,
  );
  expect(screen.getByRole('img', { name: book.title }).getAttribute('src')).toContain(
    '/api/books/book-1/cover-300-1.webp',
  );
});

it('waits for the card to approach the viewport before requesting its cover', () => {
  const intersect = deferCard();
  const { container } = showBook({ openLibraryCoverId: 123 });
  expect(container.querySelector('img[src]')).toBeNull();
  expect(screen.getAllByRole('link', { name: book.title })).toHaveLength(2);
  expect(container.querySelector('[data-tour="add"] button')).toBeTruthy();
  intersect(false);
  expect(container.querySelector('img[src]')).toBeNull();
  intersect(true);
  const cover = screen.getByRole('img', { name: book.title });
  expect(cover.getAttribute('src')).toContain('/123-M.jpg');
  fireEvent.error(cover);
  expect(cover.getAttribute('src')).toContain('/api/books/book-1/cover-300-1.webp');
});

it('loads the cover immediately on keyboard focus without replacing the focused link', () => {
  deferCard();
  const { container } = showBook();
  const link = screen.getAllByRole('link', { name: book.title })[0];
  expect(container.querySelector('img[src]')).toBeNull();
  act(() => link.focus());
  expect(document.activeElement).toBe(link);
  expect(screen.getByRole('img', { name: book.title }).getAttribute('src')).toContain(
    '/api/books/book-1/cover',
  );
});

it('shows authors below the title', () => {
  showBook();
  const authors = screen.getByText('Jane Austen, Charlotte Brontë');
  expect(screen.getByRole('heading', { name: book.title }).closest('a')?.nextElementSibling).toBe(
    authors,
  );
});

it.each(['hover', 'focus'])(
  'reveals all authors on %s when the list is shortened',
  async (trigger) => {
    showBook({
      bookAuthors: [...book.bookAuthors, { author: { firstName: 'Emily', surname: 'Brontë' } }],
    });
    const preview = screen.getByText('Jane Austen, Charlotte Brontë...');
    expect(preview.tabIndex).toBe(0);
    expect(screen.queryByRole('tooltip')).toBeNull();

    if (trigger === 'hover') {
      fireEvent.mouseEnter(preview);
    } else {
      fireEvent.focus(preview);
    }

    expect((await screen.findByRole('tooltip')).textContent).toBe(
      'Jane Austen, Charlotte Brontë, Emily Brontë',
    );
  },
);

it('keeps cover and full title linked to the book', () => {
  showBook();
  const links = screen.getAllByRole('link', { name: book.title });
  expect(links).toHaveLength(2);
  links.forEach((link) => expect(link.getAttribute('href')).toBe('/book?bookId=book-1'));
  expect(screen.getByRole('img', { name: book.title }).getAttribute('src')).toContain(
    '/api/books/book-1/cover-300-1.webp',
  );
});

it('shows one accessible numeric rating and the number of ratings', () => {
  showBook();
  expect(screen.getByLabelText('4.6 из 5').textContent).toContain('4.6');
  expect(screen.getByRole('article').textContent).toContain('128 оценок');
  expect(screen.queryByText(/Avg\./)).toBeNull();
});

it('handles books without ratings', () => {
  showBook({ averageRating: 0, bookOpinionsCount: 0 });
  expect(screen.getByText('Нет оценок')).toBeTruthy();
  expect(screen.queryByLabelText('0.0 из 5')).toBeNull();
});

it('reports successful addition to the catalogue', () => {
  const onAdded = vi.fn();
  showBook({}, onAdded);
  fireEvent.click(screen.getByRole('button', { name: 'Добавить в мои книги' }));
  expect(onAdded).toHaveBeenCalledWith(book.id);
});

it('shows existing membership without an add action', () => {
  showBook({ isActiveBook: true });
  expect(screen.getByRole('status').textContent).toContain('В ваших книгах');
  expect(screen.queryByRole('button')).toBeNull();
});

it.each([
  [1, 'оценка'],
  [2, 'оценки'],
  [5, 'оценок'],
  [11, 'оценок'],
  [21, 'оценка'],
  [22, 'оценки'],
] as const)('uses the correct rating unit for %i', (count, unit) => {
  showBook({ bookOpinionsCount: count });
  expect(screen.getByRole('article').textContent).toContain(`${count} ${unit}`);
});
