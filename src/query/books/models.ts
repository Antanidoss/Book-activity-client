export type GetBooks = {
  books: {
    totalCount: number;
    items: Array<GetBooksItem>;
  };
};

export type GetBooksItem = {
  id: string;
  title: string;
  description: string;
  isbn?: string | null;
  coverUrl: string | null;
  coverPreview?: string | null;
  openLibraryCoverId?: number | null;
  isActiveBook: boolean;
  publicEditionId?: string | null;
  averageRating: number;
  bookOpinionsCount: number;
  bookAuthors: Array<{ author: { firstName: string; surname: string } }>;
};

export type GetBookInfo = {
  bookById: GetBookInfoItem[];
};

export type GetBookInfoItem = {
  isDescriptionMachineTranslated: boolean;
  isWanted: boolean;
  id: string;
  title: string;
  description: string;
  isbn?: string | null;
  coverUrl: string | null;
  personalCoverUrl?: string | null;
  openLibraryCoverId?: number | null;
  isActiveBook: boolean;
  publicEditionId?: string | null;
  bookOpinionsCount: number;
  bookAuthors: Array<{ author: { id: string; firstName: string; surname: string } }>;
  hasOpinion: boolean;
  averageRating: number;
  bookCategories: Array<{
    category: {
      id: string;
      title: string;
    };
  }>;
};
