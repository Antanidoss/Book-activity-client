import { gql } from '@apollo/client';

export const GET_USERS = gql`
  query (
    $skip: Int
    $take: Int
    $filter: AppUserFilterInput
    $name: String
    $completedBook: String
  ) {
    users(
      skip: $skip
      take: $take
      where: $filter
      name: $name
      completedBook: $completedBook
      order: { id: ASC }
    ) {
      items {
        id
        userName
        firstName
        lastName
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
      firstName
      lastName
      avatarDataBase64
      subscriptionsCount
      subscribersCount
      isSubscribed
      description
      favoriteCategories {
        id
        title
      }
    }
  }
`;

export * from './models';

export const GET_FOLLOW_USERS = gql`
  query ($userId: UUID!, $followers: Boolean!, $skip: Int, $take: Int) {
    followUsers(userId: $userId, followers: $followers, skip: $skip, take: $take) {
      items {
        id
        userName
        avatarDataBase64
        isSubscribed
      }
      totalCount
    }
  }
`;

export const GET_PROFILE_SHELVES = gql`
  query ($userId: UUID!) {
    profileShelves(userId: $userId) {
      order
      shelves {
        id
        name
        isPublic
        count
        books {
          id
          title
          imageDataBase64
          openLibraryCoverId
        }
      }
    }
    reading: activeBooks(userId: $userId, completed: false, skip: 0, take: 3, order: { id: ASC }) {
      totalCount
      items {
        book {
          id
          title
          imageDataBase64

          openLibraryCoverId
        }
      }
    }
    finished: activeBooks(userId: $userId, completed: true, skip: 0, take: 3, order: { id: ASC }) {
      totalCount
      items {
        book {
          id
          title
          imageDataBase64

          openLibraryCoverId
        }
      }
    }
    wanted: wantedBooks(userId: $userId, skip: 0, take: 3) {
      totalCount
      items {
        id
        title
        imageDataBase64

        openLibraryCoverId
      }
    }
  }
`;
export const GET_PROFILE_SHELF_BOOKS = gql`
  query ($userId: UUID!, $shelfId: UUID!, $skip: Int!, $take: Int!) {
    profileShelfBooks(userId: $userId, shelfId: $shelfId, skip: $skip, take: $take) {
      totalCount
      items {
        id
        title
        imageDataBase64
        openLibraryCoverId
      }
    }
  }
`;
export const GET_WANTED_BOOKS = gql`
  query ($userId: UUID!, $skip: Int!, $take: Int!) {
    wantedBooks(userId: $userId, skip: $skip, take: $take) {
      totalCount
      items {
        id
        title
        imageDataBase64

        openLibraryCoverId
        isActiveBook
      }
    }
  }
`;
export const GET_PROFILE_ACTIVE_BOOKS = gql`
  query ($userId: UUID!, $skip: Int!, $take: Int!, $completed: Boolean!) {
    activeBooks(
      userId: $userId
      skip: $skip
      take: $take
      completed: $completed
      order: { id: ASC }
    ) {
      totalCount
      items {
        book {
          id
          title
          imageDataBase64

          openLibraryCoverId
        }
      }
    }
  }
`;
