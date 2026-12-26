export type CatalogBookSort = 'NEWEST' | 'OLDEST' | 'POPULAR';

export type BookFilterType = {
  bookTitle?: string | null;
  tags?: string[];
  author?: { label: string; value: string };
  averageRatingFrom: number;
  averageRatingTo: number;
  categories: Array<{ label: string; value: string }>;
};

export const isBookDefaultFilter = (filter: BookFilterType) => {
  return (
    (filter.bookTitle === undefined || filter.bookTitle === '') &&
    filter.averageRatingFrom === 0 &&
    filter.averageRatingTo === 5 &&
    !filter.categories.length &&
    !filter.tags?.length &&
    !filter.author
  );
};
