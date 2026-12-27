export enum SortBy {
  CreateDate = 'CREATED_ASC',
  CreateDateDescending = 'CREATED_DESC',
  UpdateDateDescending = 'UPDATED_DESC',
}

export type ActiveBookFilterType = {
  bookTitle?: string;
  withFullRead: boolean;
  sortBy: SortBy;
};

export const defaultActiveBookFilter: ActiveBookFilterType = {
  withFullRead: true,
  sortBy: SortBy.UpdateDateDescending,
};

export const isActiveBookDefaultFilter = (filter: ActiveBookFilterType) => {
  return (
    (filter.bookTitle === undefined || filter.bookTitle === '') &&
    filter.sortBy === defaultActiveBookFilter.sortBy &&
    filter.withFullRead === defaultActiveBookFilter.withFullRead
  );
};
