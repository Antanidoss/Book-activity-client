export type UserFilterType = {
  name: string | null;
};

export type CurrentUserType = {
  id: string;
  email?: string;
  hasPassword?: boolean;
  isDemo?: boolean;
  avatarImage: string | null;
  userName: string;
  roles: string[];
};
