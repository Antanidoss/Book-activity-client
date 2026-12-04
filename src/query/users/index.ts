import { gql } from '@apollo/client';

export const GET_USERS = gql`
  query ($skip: Int, $take: Int, $filter: AppUserFilterInput, $name: String, $completedBook: String) {
    users(skip: $skip, take: $take, where: $filter, name: $name, completedBook: $completedBook, order: { id: ASC }) {
      items {
        id
        userName
        avatarDataBase64
        isSubscribed
        completedBookCount
        bookOpinionCount
      }
      totalCount
    }
  }
`;

export const GET_USER_PROFILE = gql`
  query ($userId: UUID!) {
    userById(userId: $userId) {
      id
      userName
      avatarDataBase64
      subscriptionsCount
      subscribersCount
      isSubscribed
      description
      favoriteCategories { id title }
      activeBooks {
        id
        totalNumberPages
        numberPagesRead
        book {
          id
          title
          imageDataBase64
        }
      }
    }
  }
`;

export * from './models';

export const GET_FOLLOW_USERS = gql`
  query ($userId: UUID!, $followers: Boolean!, $skip: Int, $take: Int) {
    followUsers(userId: $userId, followers: $followers, skip: $skip, take: $take) {
      items { id userName avatarDataBase64 isSubscribed }
      totalCount
    }
  }
`;
