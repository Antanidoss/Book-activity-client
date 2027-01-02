import { gql } from '@apollo/client';

export const GET_NOTIFICATION_COUNT = gql`
  query NotificationCount {
    notifications: notificationInbox {
      totalCount
    }
  }
`;

export const GET_NOTIFICATIONS = gql`
  query NotificationPage($skip: Int!, $take: Int!) {
    notifications: notificationInbox(skip: $skip, take: $take) {
      totalCount
      items {
        id
        description
        fromUser {
          id
          avatarUrl
        }
      }
    }
  }
`;

export * from './models';

export const GET_NOTIFICATION_AVATAR = gql`
  query NotificationAvatar($userId: UUID!) {
    userById(userId: $userId) {
      avatarDataBase64
    }
  }
`;
