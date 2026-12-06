import { describe, it, expect, vi } from 'vitest';

vi.mock('common', () => ({ SortBy: { CreateDateDescending: 1 } }));
import books, { updateBookPageNumber, clearBookFilter } from './books/slice';
import activeBooks, {
  updateActiveBookPageNumber,
  updateActiveBookFilter,
  clearActiveBookFilter,
} from './activeBooks/slice';

describe('filter pagination', () => {
  it('returns the catalogue to the first page when filters are cleared', () => {
    expect(
      books(books(undefined, updateBookPageNumber(3)), clearBookFilter()).allBooksPage.pageNumber,
    ).toBe(1);
  });
  it('returns active books to the first page when filters change or clear', () => {
    const page = activeBooks(undefined, updateActiveBookPageNumber(3));
    expect(
      activeBooks(page, updateActiveBookFilter(page.allActiveBooksPage.activeBookFilter))
        .allActiveBooksPage.pageNumber,
    ).toBe(1);
    expect(activeBooks(page, clearActiveBookFilter()).allActiveBooksPage.pageNumber).toBe(1);
  });
});
