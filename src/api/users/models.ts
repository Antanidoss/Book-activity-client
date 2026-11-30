export type GetCurrentUser = {
  id: string;
  userName: string;
  email: string;

  avatarImage: string | null;
  roles: string[];
};

export type AuthUser = {
  userId: string;
  userName: string;
  email: string;

  avatarImage: string | null;
  roles: string[];
};
