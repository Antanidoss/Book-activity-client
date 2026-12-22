import { gql } from '@apollo/client';

const cardFields = `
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
    ${withTag ? '$tag: String!' : ''}
    $sort: CatalogBookSort
    $filter: BookFilterInput
  ) {
    books(
      skip: $skip
      take: $take
      ratingRange: $ratingRange
      search: $search
      ${withTag ? 'tag: $tag' : ''}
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
