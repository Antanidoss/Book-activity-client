// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import BookCover from './BookCover';

afterEach(cleanup);

it('uses the stored image when the Open Library cover is unavailable', () => {
  render(<BookCover alt="Book" imageDataBase64="YWJj" openLibraryCoverId={123} />);
  const image = screen.getByRole('img');
  expect(image.getAttribute('src')).toBe(
    'https://covers.openlibrary.org/b/id/123-M.jpg?default=false',
  );
  fireEvent.error(image);
  expect(image.getAttribute('src')).toBe('data:image/png;base64,YWJj');
});
