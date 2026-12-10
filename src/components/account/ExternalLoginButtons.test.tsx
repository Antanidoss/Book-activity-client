// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ExternalLoginButtons from './ExternalLoginButtons';

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('api/instanceAxios', () => ({
  SERVER_ADDRESS: 'https://books.example/api',
  instanceAxios: { post },
}));

afterEach(() => {
  cleanup();
  post.mockReset();
  vi.unstubAllGlobals();
});

it('submits only enabled providers with the selected session and destination', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(JSON.stringify(['Google', 'unknown']))),
  );
  render(<ExternalLoginButtons rememberMe returnTo="/activeBooks" />);
  post.mockRejectedValue(new Error('offline'));
  const button = await screen.findByRole('button', { name: 'Sign in with Google' });
  expect(button.textContent).toBe('');
  expect(button.querySelector('img')?.alt).toBe('');
  fireEvent.click(button);
  expect(post.mock.calls[0][0]).toBe('/user/external/Google/login');
  expect(Object.fromEntries(post.mock.calls[0][1])).toEqual({
    rememberMe: 'true',
    returnTo: '/activeBooks',
  });
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
  expect(screen.queryAllByRole('button')).toHaveLength(1);
});

it('starts an explicit link from settings', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockRejectedValueOnce(new Error()).mockResolvedValue(new Response('["Yandex"]')),
  );
  post.mockRejectedValue(new Error('expired'));
  render(<ExternalLoginButtons link />);
  fireEvent.click(await screen.findByRole('button', { name: 'Reload sign-in options' }));
  const button = await screen.findByRole('button', { name: 'Link Yandex' });
  expect(button.textContent).toBe('');
  expect(button.querySelector('img')?.alt).toBe('');
  fireEvent.click(button);
  expect(post.mock.calls[0][0]).toBe('/user/external/Yandex/link');
});

it('omits external buttons when no provider is configured', async () => {
  const json = vi.fn().mockResolvedValue([]);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json }));
  render(<ExternalLoginButtons />);
  await waitFor(() => expect(json).toHaveBeenCalled());
  expect(screen.queryByRole('button')).toBeNull();
});
