// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import ExternalLoginButtons from './ExternalLoginButtons';

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('api/instanceAxios', () => ({
  SERVER_ADDRESS: 'https://books.example/api',
  instanceAxios: { get, post },
}));

afterEach(() => {
  cleanup();
  get.mockReset();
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
  const button = await screen.findByRole('button', { name: 'Войти через Google' });
  expect(fetch).toHaveBeenCalledWith('https://books.example/api/user/external', expect.anything());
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
  get.mockRejectedValueOnce(new Error()).mockResolvedValue({ data: ['Yandex'] });
  post.mockRejectedValue(new Error('expired'));
  render(<ExternalLoginButtons link />);
  fireEvent.click(await screen.findByRole('button', { name: 'Загрузить способы входа ещё раз' }));
  const button = await screen.findByRole('button', { name: 'Привязать Яндекс ID' });
  expect(get).toHaveBeenCalledWith('/user/external/linkable');
  expect(screen.queryByRole('button', { name: 'Привязать Google' })).toBeNull();
  expect(button.textContent).toBe('');
  expect(button.querySelector('img')?.alt).toBe('');
  fireEvent.click(button);
  expect(post.mock.calls[0][0]).toBe('/user/external/Yandex/link');
});

it.each([false, true])('omits the whole section when the list is empty (link=%s)', async (link) => {
  const json = vi.fn().mockResolvedValue([]);
  get.mockResolvedValue({ data: [] });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json }));
  const { container } = render(<ExternalLoginButtons link={link} />);
  await waitFor(() => expect(link ? get : json).toHaveBeenCalled());
  expect(container.childElementCount).toBe(0);
});
