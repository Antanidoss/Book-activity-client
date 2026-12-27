import { ApolloClient, ApolloProvider, InMemoryCache } from '@apollo/client';
import { instanceAxios } from 'api/instanceAxios';
import { apolloClient } from 'query/apolloClient';
import { useLayoutEffect, useMemo, useState, type PropsWithChildren } from 'react';

export function SessionRoutes({ children, readerId }: PropsWithChildren<{ readerId?: string }>) {
  // Keep the first guest-to-reader transition mounted, but never share drafts across accounts.
  const [firstReader, setFirstReader] = useState(readerId);
  if (!firstReader && readerId) setFirstReader(readerId);
  const authenticated = !!readerId;
  // Even public queries can return personal picks. Never share their cache or in-flight requests.
  const client = useMemo(
    () =>
      authenticated
        ? apolloClient
        : new ApolloClient({
            link: apolloClient.link,
            cache: new InMemoryCache(),
            defaultContext: { credentials: 'omit' },
          }),
    [authenticated],
  );
  useLayoutEffect(() => {
    if (authenticated) return;
    const requests = instanceAxios.interceptors.request;
    const id = requests.use((config) => {
      if (config.method === 'get' && config.url !== '/user/getCurrentUser') {
        // XHR sends same-origin cookies even with withCredentials set to false.
        config.adapter = 'fetch';
        config.withCredentials = false;
      }

      return config;
    });

    return () => requests.eject(id);
  }, [authenticated]);

  return (
    <ApolloProvider key={readerId === firstReader ? undefined : readerId} client={client}>
      {children}
    </ApolloProvider>
  );
}
