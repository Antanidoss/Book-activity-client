import { gql } from '@apollo/client';

export const GET_BOOKS = gql`
  query (
    $skip: Int!
    $take: Int!
    $averageRatingFrom: Int
    $averageRatingTo: Int
    $search: String
    $sort: CatalogBookSort
    $filter: BookFilterInput
  ) {
    books(
      skip: $skip
      take: $take
      averageRatingFrom: $averageRatingFrom
      averageRatingTo: $averageRatingTo
      search: $search
      sort: $sort
      where: $filter
    ) {
      totalCount
      items {
        id
        title
        isActiveBook
        imageDataBase64

        openLibraryCoverId
        averageRating
        bookOpinionsCount
        bookAuthors {
          author {
            firstName
            surname
          }
        }
      }
    }
  }
`;

export const GET_BOOK_COVERS = gql`
  query BookCovers($filter: BookFilterInput!, $take: Int!) {
    books(where: $filter, take: $take) {
      items {
        id
        imageDataBase64
        openLibraryCoverId
      }
    }
  }
`;

export const GET_BOOK_INFO = gql`
  query ($bookId: UUID!) {
    bookById(bookId: $bookId) {
      id
      title
      description
      isDescriptionMachineTranslated
      isbn
      isWanted
      isActiveBook
      imageDataBase64

      openLibraryCoverId
      hasOpinion
      averageRating
      bookOpinionsCount
      bookAuthors {
        author {
          id
          surname
          firstName
        }
      }
      bookCategories {
        category {
          id
          title
        }
      }
    }
  }
`;

export * from './models';
