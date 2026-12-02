import { translate } from 'app/language';
import { ApolloClient, HttpLink, InMemoryCache } from '@apollo/client';
import { onError } from '@apollo/client/link/error';
import { message } from 'antd';
import { endSession } from '../session';

export const Order = {
  ASC: 'ASC',
  DESC: 'DESC',
};

export const apolloClient = new ApolloClient({
  link: onError(({ graphQLErrors, networkError }) => {
    if (graphQLErrors?.some((error) => error.extensions?.code === 'UNAUTHENTICATED') ||
        (networkError && 'statusCode' in networkError && networkError.statusCode === 401)) {
      endSession();
    } else if (graphQLErrors?.length || networkError) {
      message.error(translate("Something went wrong. Please try again."));
    }
  }).concat(new HttpLink({
    uri: `${import.meta.env.VITE_SERVER_ADDRESS}/graphql`,
    credentials: 'include',
  })),
  cache: new InMemoryCache(),
});
