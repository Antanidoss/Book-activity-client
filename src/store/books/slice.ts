import { PayloadAction, createSlice } from '@reduxjs/toolkit';
import { BookFilterType, CatalogBookSort } from 'common';

export type InitialBookStateType = {
  allBooksPage: {
    anchorIndex: number;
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
    anchorIndex: 0,
    totalBookCount: 0,
    bookFilter: defaultFilter,
    sort: 'NEWEST',
  },
};

export const bookSlice = createSlice({
  name: 'book',
  initialState,
  reducers: {
    updateBookAnchor: (state, action: PayloadAction<number>) => {
      state.allBooksPage.anchorIndex = action.payload;
    },
    updateBookFilter: (state, action: PayloadAction<BookFilterType>) => {
      state.allBooksPage.bookFilter = action.payload;
      state.allBooksPage.anchorIndex = 0;
    },
    updateBookSort: (state, action: PayloadAction<CatalogBookSort>) => {
      state.allBooksPage.sort = action.payload;
      state.allBooksPage.anchorIndex = 0;
    },
    clearBookFilter: (state) => {
      state.allBooksPage.bookFilter = defaultFilter;
      state.allBooksPage.sort = 'NEWEST';
      state.allBooksPage.anchorIndex = 0;
    },
    updateBookTotalCount: (state, action: PayloadAction<number>) => {
      state.allBooksPage.totalBookCount = action.payload;
    },
  },
});

export const {
  updateBookFilter,
  updateBookSort,
  updateBookAnchor,
  updateBookTotalCount,
  clearBookFilter,
} = bookSlice.actions;

export default bookSlice.reducer;
