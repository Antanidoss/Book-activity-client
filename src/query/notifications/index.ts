import { gql } from '@apollo/client';

export const GET_NOTIFICATIONS = gql`
  query ($skip: Int!, $take: Int!) {
    notifications(skip: $skip, take: $take, order: [{ timeOfCreation: DESC }, { id: ASC }]) {
      totalCount
      items {
        id
        description
        fromUser {
          id
          avatarDataBase64
        }
      }
    }
  }
`;

export * from './models';
