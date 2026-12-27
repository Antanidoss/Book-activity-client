import { gql } from '@apollo/client';
import { afterEach, expect, it, vi } from 'vitest';
import { GET_BOOK_TAGS } from './books';

const { showError } = vi.hoisted(() => ({ showError: vi.fn() }));
vi.mock('antd', () => ({ message: { error: showError } }));

afterEach(() => {
  vi.unstubAllGlobals();
  showError.mockClear();
});

it('shows a generic message when GraphQL returns an error', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ errors: [{ message: 'failure' }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
  const { apolloClient } = await import('./apolloClient');
  await expect(
    apolloClient.query({
      query: gql`
        query Test {
          test
        }
      `,
      fetchPolicy: 'no-cache',
    }),
  ).rejects.toThrow();
  expect(showError).toHaveBeenCalledOnce();
});

it('does not interrupt book browsing when the server lacks optional tags', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ errors: [{ message: 'Unknown field bookTags' }] }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
  const { apolloClient } = await import('./apolloClient');
  await expect(
    apolloClient.query({
      query: GET_BOOK_TAGS,
      variables: { bookId: 'book' },
      fetchPolicy: 'no-cache',
      context: { silent: true },
    }),
  ).rejects.toThrow();
  expect(showError).not.toHaveBeenCalled();
});

it('ends the session when a private query reports unauthenticated', async () => {
  const target = new EventTarget();
  vi.stubGlobal('window', target);
  const ended = vi.fn();
  target.addEventListener('session-ended', ended);
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          errors: [{ message: 'Войти', extensions: { code: 'UNAUTHENTICATED' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    ),
  );
  const { apolloClient } = await import('./apolloClient');
  await expect(
    apolloClient.query({
      query: gql`
        query Private {
          private
        }
      `,
      fetchPolicy: 'no-cache',
    }),
  ).rejects.toThrow();
  expect(ended).toHaveBeenCalledOnce();
  expect(showError).not.toHaveBeenCalled();
});

it('ignores a 401 from a query sent without a session cookie', async () => {
  const target = new EventTarget();
  vi.stubGlobal('window', target);
  const ended = vi.fn();
  target.addEventListener('session-ended', ended);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 401 })));
  const { apolloClient } = await import('./apolloClient');
  await expect(
    apolloClient.query({
      query: GET_BOOK_TAGS,
      variables: { bookId: 'book' },
      fetchPolicy: 'no-cache',
      context: { credentials: 'omit' },
    }),
  ).rejects.toThrow();
  expect(ended).not.toHaveBeenCalled();
});

it('ends the current session for an HTTP 401', async () => {
  const target = new EventTarget();
  vi.stubGlobal('window', target);
  const ended = vi.fn();
  target.addEventListener('session-ended', ended);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 401 })));
  const { apolloClient } = await import('./apolloClient');
  await expect(
    apolloClient.query({
      query: gql`
        query NetworkPrivate {
          private
        }
      `,
      fetchPolicy: 'no-cache',
    }),
  ).rejects.toThrow();
  expect(ended).toHaveBeenCalledOnce();
});

it('ignores an old unauthenticated response after session change', async () => {
  const target = new EventTarget();
  vi.stubGlobal('window', target);
  vi.stubGlobal('localStorage', { setItem: vi.fn() });
  const ended = vi.fn();
  target.addEventListener('session-ended', ended);
  let finish!: (response: Response) => void;
  vi.stubGlobal(
    'fetch',
    vi.fn().mockReturnValue(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    ),
  );
  const { apolloClient } = await import('./apolloClient');
  const { notifyOtherTabs } = await import('../session');
  const query = apolloClient
    .query({
      query: gql`
        query OldPrivate {
          private
        }
      `,
      fetchPolicy: 'no-cache',
    })
    .catch(() => {});
  await vi.waitFor(() => expect(finish).toBeDefined());
  notifyOtherTabs();
  finish(
    new Response(
      JSON.stringify({ errors: [{ message: 'Войти', extensions: { code: 'UNAUTHENTICATED' } }] }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ),
  );
  await query;
  expect(ended).not.toHaveBeenCalled();
});
