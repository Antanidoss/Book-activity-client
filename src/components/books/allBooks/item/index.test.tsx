// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import type { GetBooksItem } from 'query';

vi.mock('../../../activeBook/addActiveBook', () => ({
  default: ({ onAddActiveBookSuccess }: { onAddActiveBookSuccess: () => void }) => (
    <button onClick={onAddActiveBookSuccess}>Добавить в мои книги</button>
  ),
}));
vi.stubGlobal('matchMedia', () => ({
  matches: false,
  addListener: vi.fn(),
  removeListener: vi.fn(),
}));

import BookOfList from './index';

const book: GetBooksItem = {
  id: 'book-1',
  title: 'A very long book title that should remain available to readers',
  description: '',
  imageDataBase64: 'cover',
  isActiveBook: false,
  averageRating: 4.6,
  bookOpinionsCount: 128,
  bookAuthors: [
    { author: { firstName: 'Jane', surname: 'Austen' } },
    { author: { firstName: 'Charlotte', surname: 'Brontë' } },
  ],
};
const showBook = (overrides: Partial<GetBooksItem> = {}) =>
  render(
    <MemoryRouter>
      <BookOfList {...book} {...overrides} />
    </MemoryRouter>,
  );

afterEach(cleanup);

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
  expect(screen.getByRole('img', { name: book.title }).getAttribute('src')).toBe(
    'data:image/png;base64,cover',
  );
});

it('shows one accessible numeric rating and the number of ratings', () => {
  showBook();
  expect(screen.getByLabelText('4.6 из 5').textContent).toContain('4.6');
  expect(screen.getByText('128 оценок')).toBeTruthy();
  expect(screen.queryByText(/Avg\./)).toBeNull();
});

it('handles books without ratings', () => {
  showBook({ averageRating: 0, bookOpinionsCount: 0 });
  expect(screen.getByText('Пока нет оценок')).toBeTruthy();
  expect(screen.queryByLabelText('0.0 из 5')).toBeNull();
});

it('replaces the add action with membership status after successful addition', () => {
  showBook();
  fireEvent.click(screen.getByRole('button', { name: 'Добавить в мои книги' }));
  expect(screen.getByRole('status').textContent).toContain('В ваших книгах');
  expect(screen.queryByRole('button')).toBeNull();
});

it('shows existing membership without an add action', () => {
  showBook({ isActiveBook: true });
  expect(screen.getByRole('status').textContent).toContain('В ваших книгах');
  expect(screen.queryByRole('button')).toBeNull();
});
