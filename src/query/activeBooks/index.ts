import { gql } from '@apollo/client';

export const GET_ACTIVE_BOOKS = gql`
  query (
    $skip: Int!
    $take: Int!
    $withFullRead: Boolean!
    $completed: Boolean
    $shelfId: UUID
    $title: String
    $sort: LibraryPageSort!
  ) {
    activeBooks: libraryPage(
      shelfId: $shelfId
      skip: $skip
      take: $take
      withFullRead: $withFullRead
      completed: $completed
      title: $title
      sort: $sort
    ) {
      totalCount
      items {
        id
        readingFraction
        hasFile
        paperPageCount
        timeOfUpdate
        book {
          id
          title
          coverUrl
          coverPreview
          publicEditionId
          personalCoverUrl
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
