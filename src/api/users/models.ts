export type GetCurrentUser = {
  id: string;
  hasPassword: boolean;
  isDemo: boolean;
  userName: string;
  email: string;

  avatarImage: string | null;
  roles: string[];
};

export type AuthUser = {
  userId: string;
  isDemo?: boolean;
  userName: string;
  email: string;

  avatarImage: string | null;
  roles: string[];
};
