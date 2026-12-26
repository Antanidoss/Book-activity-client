// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import BookCover from './BookCover';

vi.mock('api/instanceAxios', () => ({ SERVER_ADDRESS: '/api/' }));

afterEach(cleanup);

it('shows a named placeholder when a remote-only cover fails to load', () => {
  render(<BookCover alt="Solaris" openLibraryCoverId={345} />);
  fireEvent.error(screen.getByRole('img', { name: 'Solaris' }));
  const placeholder = screen.getByRole('img', { name: 'Solaris' });
  expect(placeholder.tagName).not.toBe('IMG');
  expect(placeholder.getAttribute('aria-busy')).not.toBe('true');
});

it('shows loading until the cover loads and starts again for a different cover', () => {
  const { rerender } = render(<BookCover alt="Book" openLibraryCoverId={123} />);
  const image = screen.getByRole('img');
  expect(image.getAttribute('aria-busy')).toBe('true');
  fireEvent.load(image);
  expect(image.getAttribute('aria-busy')).toBe('false');
  rerender(<BookCover alt="Other book" openLibraryCoverId={456} />);
  expect(image.getAttribute('aria-busy')).toBe('true');
});

it('shows a named placeholder on local failure and retries a new cover version', () => {
  const { rerender } = render(<BookCover alt="Book" coverUrl="/api/books/b1/cover?v=1" />);
  fireEvent.error(screen.getByAltText('Book'));
  expect(screen.getByRole('img', { name: 'Book' }).tagName).not.toBe('IMG');
  rerender(<BookCover alt="Book" coverUrl="/api/books/b1/cover?v=2" />);
  const image = screen.getByAltText('Book');
  expect(image.getAttribute('src')).toBe('/api/api/books/b1/cover?v=2');
  expect(image.getAttribute('aria-busy')).toBe('true');
  fireEvent.load(image);
  expect(image.getAttribute('aria-busy')).toBe('false');
});

it('uses the API proxy for the stored cover only after Open Library fails', () => {
  render(<BookCover alt="Book" coverUrl="/api/books/b1/cover?v=1" openLibraryCoverId={123} />);
  const image = screen.getByRole('img');
  expect(image.getAttribute('src')).toBe(
    'https://covers.openlibrary.org/b/id/123-M.jpg?default=false',
  );
  fireEvent.error(image);
  expect(image.getAttribute('src')).toBe('/api/api/books/b1/cover?v=1');
  expect(image.getAttribute('aria-busy')).toBe('true');
  fireEvent.error(image);
  expect(screen.getByRole('img', { name: 'Book' }).tagName).not.toBe('IMG');
});
