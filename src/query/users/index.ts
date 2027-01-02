import { gql } from '@apollo/client';

const READER_FIELDS = gql`
  fragment ReaderFields on AppUser {
    id
    userName
    firstName
    lastName
    avatarDataBase64
    isSubscribed
    subscribersCount
    completedBookCount
    bookOpinionCount
  }
`;

export const GET_USERS = gql`
  query (
    $skip: Int
    $take: Int
    $filter: AppUserFilterInput
    $search: String
    $sort: ReaderSort
    $onlyUnfollowed: Boolean! = false
  ) {
    users(
      skip: $skip
      take: $take
      where: $filter
      search: $search
      sort: $sort
      onlyUnfollowed: $onlyUnfollowed
    ) {
      items {
        ...ReaderFields
      }
      totalCount
    }
  }
  ${READER_FIELDS}
`;

export const GET_READER_PICKS = gql`
  query ReaderPicks {
    readerPicksPage {
      readers {
        ...ReaderFields
      }
      sections {
        kind
        items {
          readerId
          match
          commonCount
          similarRatings
          mutualCount
          sharedCategory
          books {
            book {
              id
              title
              coverUrl
              openLibraryCoverId
            }
            grade
            myGrade
          }
          progress
          myProgress
        }
      }
    }
  }
  ${READER_FIELDS}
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
          coverUrl
          personalCoverUrl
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
          coverUrl
          personalCoverUrl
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
          coverUrl
          personalCoverUrl
          openLibraryCoverId
        }
      }
    }
    wanted: wantedBooks(userId: $userId, skip: 0, take: 3) {
      totalCount
      items {
        id
        title
        coverUrl
        personalCoverUrl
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
        coverUrl
        personalCoverUrl
        openLibraryCoverId
      }
    }
  }
`;
export const GET_WANTED_BOOKS = gql`
  query ($userId: UUID!, $skip: Int!, $take: Int!, $filter: WantedBookFilterInput) {
    wantedBooks(userId: $userId, skip: $skip, take: $take, where: $filter) {
      totalCount
      items {
        id
        title
        coverUrl
        coverPreview
        personalCoverUrl
        openLibraryCoverId
        isActiveBook
        publicEditionId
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
          coverUrl
          personalCoverUrl
          openLibraryCoverId
        }
      }
    }
  }
`;
