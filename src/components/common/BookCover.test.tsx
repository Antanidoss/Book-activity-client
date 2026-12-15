// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import BookCover from './BookCover';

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

it('keeps loading the saved cover after an external image fails and stops on a final error', () => {
  render(<BookCover alt="Book" imageDataBase64="YWJj" openLibraryCoverId={123} />);
  const image = screen.getByRole('img');
  fireEvent.error(image);
  expect(image.getAttribute('aria-busy')).toBe('true');
  fireEvent.error(image);
  expect(image.getAttribute('aria-busy')).toBe('false');
});

it('uses the stored image when the Open Library cover is unavailable', () => {
  render(<BookCover alt="Book" imageDataBase64="YWJj" openLibraryCoverId={123} />);
  const image = screen.getByRole('img');
  expect(image.getAttribute('src')).toBe(
    'https://covers.openlibrary.org/b/id/123-M.jpg?default=false',
  );
  fireEvent.error(image);
  expect(image.getAttribute('src')).toBe('data:image/png;base64,YWJj');
});
