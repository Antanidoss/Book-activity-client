export type GetBookOpinions = {
  bookOpinions: {
    totalCount: number;
    items: GetBookOpinionsItem[];
  };
};

export type Review = {
  id: string;
  grade: number;
  description: string;
};

export type ProfileReview = Review & {
  bookId: string;
  bookTitle: string;
  bookImageDataBase64: string | null;
  bookOpenLibraryCoverId: number | null;
};

export type GetBookOpinionsItem = Review & {
  user: {
    id: string;
    avatarDataBase64: string | null;
    userName: string;
  };
  hasLike: boolean;
  hasDislike: boolean;
  bookId: string;
  likesCount: number;
  dislikesCount: number;
};

export type GetBookOpinionByUserId = {
  bookOpinions: {
    items: GetBookOpinionByUserIdItem[];
  };
};

export type GetBookOpinionByUserIdItem = Review & {
  likesCount: number;
  dislikesCount: number;
};
