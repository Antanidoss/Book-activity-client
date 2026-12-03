import { gql } from '@apollo/client';

export const GET_LAST_BOOK_NOTES = gql`
  query ($take: Int!, $userId: UUID!) {
    bookNotes(take: $take, order: { timeOfCreation: DESC }, userId: $userId) {
      items {
        id
        note
        activeBook {
          book {
            id
            title
          }
        }
      }
    }
  }
`;

export * from './models';
