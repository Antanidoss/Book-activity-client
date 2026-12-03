export type GetActiveBooks = {
  activeBooks: {
    totalCount: number;
    items: GetActiveBooksItem[];
  };
};

export type GetActiveBooksItem = {
  id: string;
  totalNumberPages: number | null;
  numberPagesRead: number;
  readingFraction: number;
  book: {
    id: string;
    title: string;
    imageDataBase64: string;
    averageRating: number;
    hasOpinion: boolean;
    bookOpinionCount: number;
  };
};
