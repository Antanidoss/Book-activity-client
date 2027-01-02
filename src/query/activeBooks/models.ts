export type GetActiveBooks = {
  activeBooks: {
    totalCount: number;
    items: LibraryBook[];
  };
};

export type LibraryBook =
  | GetActiveBooksItem
  | { id: null; hasFile: boolean; book: GetActiveBooksItem['book'] };

export type GetActiveBooksItem = {
  id: string;
  readingFraction: number;
  hasFile: boolean;
  paperPageCount?: number | null;
  timeOfUpdate: string;
  book: {
    id: string;
    title: string;
    coverUrl: string | null;
    coverPreview?: string | null;
    publicEditionId?: string | null;
    personalCoverUrl?: string | null;
    openLibraryCoverId?: number | null;
    averageRating: number;
    hasOpinion: boolean;
    isWanted?: boolean;
    bookOpinionCount: number;
  };
};
