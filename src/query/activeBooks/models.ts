export type GetActiveBooks = {
  activeBooks: {
    totalCount: number;
    items: GetActiveBooksItem[];
  };
};

export type GetActiveBooksItem = {
  id: string;
  readingFraction: number;
  paperPageCount?: number | null;
  book: {
    id: string;
    title: string;
    imageDataBase64: string | null;
    openLibraryCoverId?: number | null;
    averageRating: number;
    hasOpinion: boolean;
    bookOpinionCount: number;
  };
};
