import { RootState } from '../redux-store';

export const bookSelectors = {
  sort: (state: RootState) => state.books.allBooksPage.sort,
  anchorIndex: (state: RootState) => state.books.allBooksPage.anchorIndex,
  totalCount: (state: RootState) => {
    return state.books.allBooksPage.totalBookCount;
  },
  filter: (state: RootState) => {
    return state.books.allBooksPage.bookFilter;
  },
};
