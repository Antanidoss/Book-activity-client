import { gql } from '@apollo/client';

export const GET_CATEGORIES_BY_TITLE = gql`
  query ($title: String!, $take: Int!) {
    categories: categorySuggestions(title: $title, take: $take) {
      items {
        id
        title
      }
    }
  }
`;

export * from './models';
