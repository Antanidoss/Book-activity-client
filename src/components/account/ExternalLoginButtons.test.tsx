// @vitest-environment jsdom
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
  const { rerender } = render(<ExternalLoginButtons disabled rememberMe returnTo="/activeBooks" />);
  post.mockRejectedValue(new Error('offline'));
  const button = await screen.findByRole('button', { name: 'Войти через Google' });
  expect(fetch).toHaveBeenCalledWith('https://books.example/api/user/external', expect.anything());
  expect(button.textContent).toBe('');
  expect(button.querySelector('img')?.alt).toBe('');
  expect((button as HTMLButtonElement).disabled).toBe(true);
  rerender(<ExternalLoginButtons rememberMe returnTo="/activeBooks" />);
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
    vi.fn().mockImplementation(async () => Response.json(['Google', 'Yandex'])),
  );
  get.mockRejectedValueOnce(new Error()).mockResolvedValue({ data: ['Yandex'] });
  post.mockRejectedValue(new Error('expired'));
  render(<ExternalLoginButtons link />);
  const retry = await screen.findByRole('button', { name: 'Загрузить способы входа ещё раз' });
  expect(screen.queryByText('Привязан')).toBeNull();
  fireEvent.click(retry);
  const button = await screen.findByRole('button', { name: 'Привязать Яндекс ID' });
  expect(get).toHaveBeenCalledWith('/user/external/linkable');
  expect(screen.queryByRole('button', { name: 'Привязать Google' })).toBeNull();
  expect(screen.getByText('Google').parentElement?.textContent).toContain('Привязан');
  expect(button.textContent).toBe('Привязать');
  fireEvent.click(button);
  expect(post.mock.calls[0][0]).toBe('/user/external/Yandex/link');
});

it.each([
  { enabled: ['Google', 'Yandex'], available: [], linked: ['Google', 'Яндекс ID'] },
  { enabled: ['Google', 'Yandex'], available: ['Google'], linked: ['Яндекс ID'] },
  { enabled: ['Google', 'Yandex'], available: ['Google', 'Yandex'], linked: [] },
  { enabled: ['Yandex'], available: ['Yandex'], linked: [] },
])(
  'shows linked services for $enabled with $available available',
  async ({ enabled, available, linked }) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(enabled)));
    get.mockResolvedValue({ data: available });
    render(<ExternalLoginButtons link />);
    await screen.findByText('Способы входа');
    expect(screen.queryAllByText('Привязан')).toHaveLength(linked.length);
    for (const name of linked) {
      expect(screen.getByText(name).parentElement?.textContent).toContain('Привязан');
    }

    expect(screen.queryAllByRole('button')).toHaveLength(available.length);
    if (!enabled.includes('Google')) expect(screen.queryByText('Google')).toBeNull();
  },
);

it('does not infer linked services from an invalid response', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(['Google'])));
  get.mockResolvedValue({ data: [null] });
  render(<ExternalLoginButtons link />);
  await screen.findByRole('button', { name: 'Загрузить способы входа ещё раз' });
  expect(screen.queryByText('Привязан')).toBeNull();
});

it.each([false, true])('omits the whole section when the list is empty (link=%s)', async (link) => {
  const json = vi.fn().mockResolvedValue([]);
  get.mockResolvedValue({ data: [] });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json }));
  const { container } = render(<ExternalLoginButtons link={link} />);
  await waitFor(() => expect(link ? get : json).toHaveBeenCalled());
  expect(container.childElementCount).toBe(0);
});
