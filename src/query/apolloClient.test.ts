import { gql } from '@apollo/client';
import { afterEach, expect, it, vi } from 'vitest';

const { showError } = vi.hoisted(() => ({ showError: vi.fn() }));
vi.mock('antd', () => ({ message: { error: showError } }));

afterEach(() => { vi.unstubAllGlobals(); showError.mockClear(); });

it('shows a generic message when GraphQL returns an error', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ errors: [{ message: 'failure' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
  const { apolloClient } = await import('./apolloClient');
  await expect(apolloClient.query({ query: gql`query Test { test }`, fetchPolicy: 'no-cache' })).rejects.toThrow();
  expect(showError).toHaveBeenCalledOnce();
});

it('ends the session when a private query reports unauthenticated', async () => {
  const target = new EventTarget();
  vi.stubGlobal('window', target);
  const ended = vi.fn();
  target.addEventListener('session-ended', ended);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ errors: [{ message: 'Sign in', extensions: { code: 'UNAUTHENTICATED' } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } })));
  const { apolloClient } = await import('./apolloClient');
  await expect(apolloClient.query({ query: gql`query Private { private }`, fetchPolicy: 'no-cache' })).rejects.toThrow();
  expect(ended).toHaveBeenCalledOnce();
  expect(showError).not.toHaveBeenCalled();
});
