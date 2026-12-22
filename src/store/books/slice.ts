import { PayloadAction, createSlice } from '@reduxjs/toolkit';
import { BOOKS_PER_PAGE } from 'common/constants';
import { BookFilterType, CatalogBookSort } from 'common';

export type InitialBookStateType = {
  allBooksPage: {
    pageSize: number;
    pageNumber: number;
    totalBookCount: number;
    bookFilter: BookFilterType;
    sort: CatalogBookSort;
  };
};

const defaultFilter: BookFilterType = {
  averageRatingFrom: 0,
  averageRatingTo: 5,
  categories: [],
};

const initialState: InitialBookStateType = {
  allBooksPage: {
    pageSize: BOOKS_PER_PAGE,
    pageNumber: 1,
    totalBookCount: 0,
    bookFilter: defaultFilter,
    sort: 'NEWEST',
  },
};

export const bookSlice = createSlice({
  name: 'book',
  initialState,
  reducers: {
    updateBookPageNumber: (state, action: PayloadAction<number>) => {
      state.allBooksPage.pageNumber = action.payload;
    },
    updateBookFilter: (state, action: PayloadAction<BookFilterType>) => {
      state.allBooksPage.bookFilter = action.payload;
      state.allBooksPage.pageNumber = 1;
    },
    updateBookSort: (state, action: PayloadAction<CatalogBookSort>) => {
      state.allBooksPage.sort = action.payload;
      state.allBooksPage.pageNumber = 1;
    },
    clearBookFilter: (state) => {
      state.allBooksPage.bookFilter = defaultFilter;
      state.allBooksPage.sort = 'NEWEST';
      state.allBooksPage.pageNumber = 1;
    },
    updateBookTotalCount: (state, action: PayloadAction<number>) => {
      state.allBooksPage.totalBookCount = action.payload;
    },
  },
});

export const {
  updateBookFilter,
  updateBookSort,
  updateBookPageNumber,
  updateBookTotalCount,
  clearBookFilter,
} = bookSlice.actions;

export default bookSlice.reducer;
