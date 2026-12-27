export type GetNotifications = {
  notifications: {
    totalCount: number;
    items?: GetNotificationsItem[];
  };
};

export type GetNotificationsItem = {
  id: string;
  description: string;
  fromUser?: {
    id: string;
    avatarUrl: string | null;
  } | null;
};
