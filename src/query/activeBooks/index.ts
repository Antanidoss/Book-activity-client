import { gql } from '@apollo/client';

export const GET_ACTIVE_BOOKS = gql`
  query (
    $skip: Int!
    $take: Int!
    $withFullRead: Boolean!
    $completed: Boolean
    $shelfId: UUID
    $filter: LibraryBookFilterInput
    $order: [LibraryBookSortInput!]
  ) {
    activeBooks: libraryBooks(
      shelfId: $shelfId
      skip: $skip
      take: $take
      withFullRead: $withFullRead
      completed: $completed
      order: $order
      where: $filter
    ) {
      totalCount
      items {
        id
        readingFraction
        paperPageCount
        timeOfUpdate
        book {
          id
          title
          imageDataBase64

          openLibraryCoverId
          averageRating
          hasOpinion
          isWanted
        }
      }
    }
  }
`;

export * from './models';
