import { gql } from '@apollo/client';

export const GET_BOOK_OPINIONS = gql`
  query ($bookId: UUID!, $skip: Int!, $take: Int!) {
    bookOpinions(
      where: { bookId: { eq: $bookId } }
      skip: $skip
      take: $take
      order: { userId: ASC }
    ) {
      totalCount
      items {
        id
        user {
          id
          userName
          avatarDataBase64
        }
        description
        hasLike
        hasDislike
        bookId
        grade
        likesCount
        dislikesCount
      }
    }
  }
`;

export const GET_BOOK_OPINION_BY_USER_ID = gql`
  query ($bookId: UUID!, $userId: UUID!) {
    bookOpinions(where: { and: [{ bookId: { eq: $bookId } }, { userId: { eq: $userId } }] }) {
      items {
        id
        bookId
        likesCount
        dislikesCount
        grade
        description
        user {
          id
        }
      }
    }
  }
`;

export const GET_PROFILE_REVIEWS = gql`
  query ProfileReviews($userId: UUID!, $skip: Int!, $take: Int!) {
    profileReviews(userId: $userId, skip: $skip, take: $take) {
      totalCount
      items {
        id
        grade
        description
        bookId
        bookTitle
        bookImageDataBase64
        bookOpenLibraryCoverId
      }
    }
  }
`;

export * from './models';
