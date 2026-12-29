import { gql } from '@apollo/client';

const cardFields = `
  id
  title
  isActiveBook
  coverUrl
  openLibraryCoverId
  averageRating
  bookOpinionsCount
  bookAuthors {
    author {
      firstName
      surname
    }
  }
`;

export const GET_LIBRARY_PICKS = gql`
  query LibraryPicks {
    libraryPicks {
      kind
      items { ${cardFields} }
    }
  }
`;

const catalogQuery = (withTag: boolean) => gql`
  query (
    $skip: Int!
    $take: Int!
    $ratingRange: CatalogRatingRangeInput
    $search: String
    ${withTag ? '$tags: [String!]!' : ''}
    $sort: CatalogBookSort
    $filter: BookFilterInput
  ) {
    books(
      skip: $skip
      take: $take
      ratingRange: $ratingRange
      search: $search
      ${withTag ? 'tags: $tags' : ''}
      sort: $sort
      where: $filter
    ) {
      totalCount
      items { ${cardFields} }
    }
  }
`;

export const GET_BOOKS = catalogQuery(false);
export const GET_BOOKS_BY_TAG = catalogQuery(true);

export const GET_TAG_SUGGESTIONS = gql`
  query TagSuggestions($title: String!, $take: Int!) {
    tagSuggestions(title: $title, take: $take)
  }
`;

export const GET_BOOK_TAGS = gql`
  query BookTags($bookId: UUID!) {
    bookTags(bookId: $bookId)
  }
`;

export const GET_BOOK_COVERS = gql`
  query BookCovers($filter: BookFilterInput!, $take: Int!) {
    books(where: $filter, take: $take) {
      items {
        id
        coverUrl
        openLibraryCoverId
      }
    }
  }
`;

export const GET_BOOK_INFO = gql`
  query ($bookId: UUID!) {
    bookById: bookDetails(bookId: $bookId) {
      id
      title
      description
      isDescriptionMachineTranslated
      isbn
      isWanted
      isActiveBook
      coverUrl
      personalCoverUrl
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
