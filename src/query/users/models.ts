export type ProfileBook = {
  id: string;
  title: string;
  coverUrl: string | null;
  coverPreview?: string | null;
  publicEditionId?: string | null;
  personalCoverUrl?: string | null;
  openLibraryCoverId?: number | null;
  isActiveBook?: boolean;
};

export type GetUserProfile = {
  userById: {
    id: string;
    userName: string;
    firstName?: string | null;
    lastName?: string | null;
    description: string;
    favoriteCategories: { id: string; title: string }[];
    avatarDataBase64: string | null;
    subscriptionsCount: number;
    subscribersCount: number;
    isSubscribed: boolean;
  };
};

export type GetUsers = {
  users: {
    totalCount: number;
    items: GetUsersItem[];
  };
};

export type GetUsersItem = {
  id: string;
  userName: string;
  firstName?: string | null;
  lastName?: string | null;
  avatarDataBase64: string | null;
  isSubscribed: boolean;
  subscribersCount: number;
  completedBookCount: number;
  bookOpinionCount: number;
};

export type ReaderSort = 'POPULAR' | 'TRENDING' | 'COMPLETED' | 'REVIEWS' | 'NEWEST';

export type ReaderPick = {
  reader: GetUsersItem;
  match: number | null;
  commonCount: number;
  similarRatings: number;
  mutualCount: number;
  sharedCategory: string | null;
  books: { book: ProfileBook; grade: number | null; myGrade: number | null }[];
  progress: number | null;
  myProgress: number | null;
};

export type ReaderSection = {
  kind: 'SIMILAR' | 'TOGETHER' | 'DISCOVER' | 'CIRCLE';
  items: ReaderPick[];
};

export type GetReaderPicks = {
  readerPicksPage: {
    readers: GetUsersItem[];
    sections: {
      kind: ReaderSection['kind'];
      items: (Omit<ReaderPick, 'reader'> & { readerId: string })[];
    }[];
  };
};
