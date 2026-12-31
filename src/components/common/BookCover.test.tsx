// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import BookCover, { GoogleBooksCredit } from './BookCover';

vi.mock('api/instanceAxios', () => ({ SERVER_ADDRESS: '/api/' }));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

it('uses the CDN only for public thumbnails and keeps originals on the API', () => {
  vi.stubEnv('VITE_COVER_CDN_URL', 'https://cdn.example/');
  const coverUrl = '/api/books/b1/cover?v=63934156953885764';
  const { rerender } = render(
    <BookCover alt="Book" coverUrl={coverUrl} personalCoverUrl="/mine" />,
  );
  const image = screen.getByAltText('Book');
  expect(image.getAttribute('src')).toBe('/api/mine');
  rerender(<BookCover alt="Book" coverUrl={coverUrl} fullSize />);
  expect(image.getAttribute('src')).toBe('/api' + coverUrl);
  rerender(<BookCover alt="Book" coverUrl={coverUrl} />);
  expect(image.getAttribute('src')).toBe(
    'https://cdn.example/api/books/b1/cover-300-63934156953885764.webp',
  );
  fireEvent.error(image);
  expect(image.getAttribute('src')).toBe('/api' + coverUrl);
  fireEvent.error(image);
  expect(screen.getByRole('img', { name: 'Book' }).tagName).not.toBe('IMG');
  rerender(<BookCover alt="Book" coverUrl="/api/books/b1/cover?v=4" />);
  expect(screen.getByAltText('Book').getAttribute('src')).toBe(
    'https://cdn.example/api/books/b1/cover-300-4.webp',
  );
});

it('previews only an already loaded public thumbnail while the matching original loads', () => {
  const coverUrl = '/api/books/preview/cover?v=22';
  const { unmount } = render(<BookCover alt="Book" coverUrl={coverUrl} />);
  const thumbnail = screen.getByAltText('Book') as HTMLImageElement;
  fireEvent.load(thumbnail);
  unmount();

  const { rerender } = render(<BookCover alt="Book" coverUrl={coverUrl} fullSize />);
  const image = screen.getByAltText('Book') as HTMLImageElement;
  expect(image.getAttribute('src')).toBe('/api' + coverUrl);
  expect(image.style.backgroundImage).toContain('cover-300-22.webp');
  fireEvent.load(image);
  expect(image.style.backgroundImage).toBe('');

  rerender(<BookCover alt="Book" coverUrl={coverUrl} fullSize personalCoverUrl="/mine" />);
  expect(image.style.backgroundImage).toBe('');
  rerender(<BookCover alt="Book" coverUrl="/api/books/preview/cover?v=23" fullSize />);
  expect(image.style.backgroundImage).toBe('');
});

it('shows the inline WebP immediately while a catalog thumbnail loads', () => {
  const props = { alt: 'Title', coverUrl: '/api/books/b1/cover?v=11', coverPreview: 'UklGRg==' };
  const { rerender } = render(<BookCover {...props} />);
  const image = screen.getByAltText('Title');
  expect(image.style.backgroundImage).toContain('data:image/webp;base64,UklGRg==');
  expect(image.getAttribute('src')).toContain('cover-300-11.webp');
  rerender(<BookCover {...props} personalCoverUrl="/mine" />);
  expect(image.style.backgroundImage).toBe('');
  rerender(<BookCover {...props} openLibraryCoverId={123} />);
  expect(image.style.backgroundImage).toBe('');
  rerender(<BookCover {...props} />);
  fireEvent.load(image);
  expect(image.style.backgroundImage).toBe('');
});

it('uses one bundled image for confirmed placeholders and still prefers an edition cover', () => {
  const props = { alt: 'Title', coverPreview: '', coverUrl: '/api/books/empty/cover?v=1' };
  const { rerender } = render(<BookCover {...props} />);
  const image = screen.getByAltText('Title');
  expect(image.getAttribute('src')).not.toContain('/api/books/');
  rerender(<BookCover {...props} openLibraryCoverId={123} />);
  expect(image.getAttribute('src')).toContain('covers.openlibrary.org');
});

it('links only confirmed covers to the corresponding Google Books edition', () => {
  const { rerender } = render(<GoogleBooksCredit coverUrl="/cover?v=1" />);
  expect(screen.queryByRole('link')).toBeNull();
  rerender(<GoogleBooksCredit coverUrl="/cover?v=1&googleBooks=0747532699" />);
  expect(screen.getByRole('link', { name: 'Google Books' }).getAttribute('href')).toBe(
    'https://books.google.com/books?vid=ISBN0747532699',
  );
});

it('loads a verified Google Books cover without a key and falls back to the stored cover', () => {
  const url = '/api/books/b1/cover?v=3&googleBooks=9785386094362';
  render(<BookCover alt="Book" coverUrl={url} />);
  const image = screen.getByAltText('Book');
  expect(image.getAttribute('src')).toBe(
    'https://books.google.com/books/content?vid=ISBN9785386094362&printsec=frontcover&img=1&zoom=1&source=gbs_api',
  );
  fireEvent.error(image);
  expect(image.getAttribute('src')).toBe('/api/api/books/b1/cover-300-3.webp');
  fireEvent.error(image);
  expect(image.getAttribute('src')).toBe('/api/api/books/b1/cover?v=3');
});

it('ignores malformed Google identifiers and prefers Open Library', () => {
  const { rerender } = render(<BookCover alt="Book" coverUrl="/cover?v=2&googleBooks=bad" />);
  expect(screen.getByAltText('Book').getAttribute('src')).not.toContain('google.com');
  rerender(
    <BookCover
      alt="Book"
      coverUrl="/cover?v=2&googleBooks=9785386094362"
      openLibraryCoverId={42}
    />,
  );
  expect(screen.getByAltText('Book').getAttribute('src')).toContain('covers.openlibrary.org');
});

it('falls back from an unavailable personal cover to the public sources', () => {
  render(
    <BookCover alt="Book" personalCoverUrl="/mine" openLibraryCoverId={7} coverUrl="/stored" />,
  );
  const image = screen.getByAltText('Book');
  expect(image.getAttribute('src')).toBe('/api/mine');
  fireEvent.error(image);
  expect(image.getAttribute('src')).toContain('/b/id/7-M.jpg');
  fireEvent.error(image);
  expect(image.getAttribute('src')).toBe('/api/stored');
});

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
  const { rerender } = render(<BookCover fullSize alt="Book" coverUrl="/api/books/b1/cover?v=1" />);
  fireEvent.error(screen.getByAltText('Book'));
  expect(screen.getByRole('img', { name: 'Book' }).tagName).not.toBe('IMG');
  rerender(<BookCover fullSize alt="Book" coverUrl="/api/books/b1/cover?v=2" />);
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
  expect(image.getAttribute('src')).toBe('/api/api/books/b1/cover-300-1.webp');
  fireEvent.error(image);
  expect(image.getAttribute('src')).toBe('/api/api/books/b1/cover?v=1');
  expect(image.getAttribute('aria-busy')).toBe('true');
  fireEvent.error(image);
  expect(screen.getByRole('img', { name: 'Book' }).tagName).not.toBe('IMG');
});
