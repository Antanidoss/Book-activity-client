export type GetCurrentUser = {
  id: string;
  registrationSession?: boolean;
  hasPassword: boolean;
  isDemo: boolean;
  userName: string;
  email: string | null;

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
