export type ProfileBook = {
  id: string;
  title: string;
  imageDataBase64: string | null;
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
  completedBookCount: number;
  bookOpinionCount: number;
};
