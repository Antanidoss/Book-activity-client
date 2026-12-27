import { translate } from 'app/language';
import { ApolloClient, ApolloLink, HttpLink, InMemoryCache } from '@apollo/client';
import { onError } from '@apollo/client/link/error';
import { message } from 'antd';
import { endSession, getSessionGeneration } from '../session';
import { apiErrorMessage } from '../api/apiErrorMessage';

export const apolloClient = new ApolloClient({
  link: new ApolloLink((operation, forward) => {
    operation.setContext({ sessionGeneration: getSessionGeneration() });

    return forward(operation);
  })
    .concat(
      onError(({ graphQLErrors, networkError, operation }) => {
        if (
          graphQLErrors?.some((error) => error.extensions?.code === 'UNAUTHENTICATED') ||
          (networkError && 'statusCode' in networkError && networkError.statusCode === 401)
        ) {
          const { credentials, sessionGeneration } = operation.getContext();
          if (credentials !== 'omit' && sessionGeneration === getSessionGeneration()) endSession();
        } else if (!operation.getContext().silent && (graphQLErrors?.length || networkError)) {
          message.error(translate(apiErrorMessage(graphQLErrors?.[0]?.extensions)));
        }
      }),
    )
    .concat(
      new HttpLink({
        uri: `${import.meta.env.VITE_SERVER_ADDRESS}/graphql`,
        credentials: 'include',
      }),
    ),
  cache: new InMemoryCache(),
});
