import { describe, it, expect } from 'vitest';
import { isActiveBookDefaultFilter, SortBy } from 'common/models/activeBooks';
import books, { updateBookAnchor, clearBookFilter } from './books/slice';
import activeBooks, {
  updateActiveBookPageNumber,
  updateActiveBookFilter,
  clearActiveBookFilter,
} from './activeBooks/slice';

describe('filter pagination', () => {
  it('returns the catalogue to the first page when filters are cleared', () => {
    expect(
      books(books(undefined, updateBookAnchor(80)), clearBookFilter()).allBooksPage.anchorIndex,
    ).toBe(0);
  });
  it('restores most recently updated books first when clearing a custom sort', () => {
    const page = activeBooks(undefined, updateActiveBookPageNumber(3));
    const filter = page.allActiveBooksPage.activeBookFilter;
    expect(filter.sortBy).toBe(SortBy.UpdateDateDescending);
    expect(isActiveBookDefaultFilter(filter)).toBe(true);

    const sorted = activeBooks(
      page,
      updateActiveBookFilter({ ...filter, sortBy: SortBy.CreateDateDescending }),
    );
    expect(sorted.allActiveBooksPage.pageNumber).toBe(1);
    expect(isActiveBookDefaultFilter(sorted.allActiveBooksPage.activeBookFilter)).toBe(false);

    const nextPage = activeBooks(sorted, updateActiveBookPageNumber(2));
    const reset = activeBooks(nextPage, clearActiveBookFilter()).allActiveBooksPage;
    expect(reset.pageNumber).toBe(1);
    expect(reset.activeBookFilter).toEqual(filter);
  });
});
