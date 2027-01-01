export type CurrentUserType = {
  id: string;
  email?: string | null;
  hasPassword?: boolean;
  isDemo?: boolean;
  avatarImage: string | null;
  userName: string;
  roles: string[];
};
