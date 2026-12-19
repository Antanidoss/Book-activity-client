export type GetActiveBooks = {
  activeBooks: {
    totalCount: number;
    items: LibraryBook[];
  };
};

export type LibraryBook = GetActiveBooksItem | { id: null; book: GetActiveBooksItem['book'] };

export type GetActiveBooksItem = {
  id: string;
  readingFraction: number;
  paperPageCount?: number | null;
  timeOfUpdate: string;
  book: {
    id: string;
    title: string;
    imageDataBase64: string | null;
    openLibraryCoverId?: number | null;
    averageRating: number;
    hasOpinion: boolean;
    isWanted?: boolean;
    bookOpinionCount: number;
  };
};
