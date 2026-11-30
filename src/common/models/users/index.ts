export type UserFilterType = {
  name: string | null;
};

export type CurrentUserType = {
  id: string;
  avatarImage: string | null;
  userName: string;
  roles: string[];
};
