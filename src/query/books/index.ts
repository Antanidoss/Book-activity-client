import { gql } from '@apollo/client';

const suggestionFields = `
  id
  title
  coverUrl
  openLibraryCoverId
  bookAuthors {
    author {
      firstName
      surname
    }
  }
`;

const cardFields = `
  ${suggestionFields}
  coverPreview
  isActiveBook
  publicEditionId
  averageRating
  bookOpinionsCount
`;

export const GET_LIBRARY_PICKS = gql`
  query LibraryPicks {
    libraryPicks {
      kind
      items { ${cardFields} }
    }
  }
`;

const catalogQuery = (withTag: boolean, fields = cardFields) => gql`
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
      items { ${fields} }
    }
  }
`;

export const GET_BOOKS = catalogQuery(false);
export const GET_BOOKS_BY_TAG = catalogQuery(true);

export const GET_BOOK_SUGGESTIONS = catalogQuery(false, suggestionFields);
export const GET_TAGGED_BOOK_SUGGESTIONS = catalogQuery(true, suggestionFields);

export const GET_LIBRARY_SUGGESTIONS = gql`
  query LibrarySuggestions(
    $title: String!
    $take: Int!
    $withFullRead: Boolean!
    $completed: Boolean
    $shelfId: UUID
    $order: [LibraryBookSortInput!]!
  ) {
    books: libraryBooks(
      take: $take
      withFullRead: $withFullRead
      completed: $completed
      shelfId: $shelfId
      order: $order
      where: { book: { title: { contains: $title } } }
    ) {
      totalCount
      items {
        id
        readingFraction
        book { ${suggestionFields} personalCoverUrl isWanted }
      }
    }
  }
`;

export const GET_WANTED_SUGGESTIONS = gql`
  query WantedSuggestions($userId: UUID!, $title: String!, $take: Int!) {
    books: wantedBooks(userId: $userId, take: $take, where: { title: { contains: $title } }) {
      totalCount
      items { ${suggestionFields} personalCoverUrl }
    }
  }
`;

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
      publicEditionId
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
