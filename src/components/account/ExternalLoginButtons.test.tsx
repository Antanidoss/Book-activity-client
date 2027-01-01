// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { advanceSessionGeneration, SESSION_CHANGED, SESSION_RECHECK } from '../../session';
import { TelegramRequest } from '../../telegram';
import ExternalLoginButtons from './ExternalLoginButtons';

const { get, post } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
const loginTelegram = vi.hoisted(() => vi.fn());
vi.mock('api/users', () => ({ userApi: { loginTelegram } }));
vi.mock('api/instanceAxios', () => ({
  SERVER_ADDRESS: 'https://books.example/api',
  instanceAxios: { get, post },
}));

afterEach(() => {
  cleanup();
  loginTelegram.mockReset();
  get.mockReset();
  post.mockReset();
  vi.unstubAllGlobals();
});

it.each(['Google', 'Telegram'])(
  'submits only enabled %s with the selected session and destination',
  async (provider) => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json([provider, 'telegram', 'unknown'])),
    );
    const { rerender } = render(
      <ExternalLoginButtons disabled rememberMe returnTo="/activeBooks" />,
    );
    post.mockRejectedValue(new Error('offline'));
    const button = await screen.findByRole('button', { name: `Войти через ${provider}` });
    expect(fetch).toHaveBeenCalledWith(
      'https://books.example/api/user/external',
      expect.anything(),
    );
    expect(button.textContent).toBe('');
    expect(button.querySelector('img')?.alt).toBe('');
    expect((button as HTMLButtonElement).disabled).toBe(true);
    rerender(<ExternalLoginButtons rememberMe returnTo="/activeBooks" />);
    fireEvent.click(button);
    expect(post.mock.calls[0][0]).toBe(`/user/external/${provider}/login`);
    expect(Object.fromEntries(post.mock.calls[0][1])).toEqual({
      rememberMe: 'true',
      returnTo: '/activeBooks',
    });
    await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
    expect(screen.queryAllByRole('button')).toHaveLength(1);
  },
);

it.each([true, false])(
  'opens external OAuth and reconciles the cookie after a late response (linked=%s)',
  async (linked) => {
    const openLink = vi.fn();
    vi.stubGlobal('Telegram', { WebApp: { initData: 'private', openLink } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(['Google', 'Telegram'])));
    render(
      <TelegramRequest.Provider value="proof">
        <ExternalLoginButtons />
      </TelegramRequest.Provider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Войти через Google' }));
    expect(screen.queryByRole('button', { name: 'Войти через Telegram' })).toBeNull();
    expect(openLink).toHaveBeenCalledWith(
      location.origin + '/telegram#provider=Google&request=proof',
    );
    expect(post).not.toHaveBeenCalled();
    const recheck = vi.fn();
    window.addEventListener(SESSION_RECHECK, recheck);
    localStorage.removeItem(SESSION_CHANGED);
    try {
      let finish!: () => void;
      loginTelegram.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = () => resolve({ linked });
          }),
      );
      fireEvent.click(screen.getByText('Я подтвердил привязку'));
      advanceSessionGeneration();
      finish();
      await waitFor(() => expect(recheck).toHaveBeenCalledOnce());
      expect(localStorage.getItem(SESSION_CHANGED)).toBeTruthy();
    } finally {
      window.removeEventListener(SESSION_RECHECK, recheck);
      localStorage.removeItem(SESSION_CHANGED);
    }
  },
);

it('checks a pending browser link on return and keeps the manual fallback', async () => {
  const openLink = vi.fn();
  const onEvent = vi.fn();
  const offEvent = vi.fn();
  vi.stubGlobal('Telegram', { WebApp: { initData: 'signed', openLink, onEvent, offEvent } });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(['Yandex'])));
  loginTelegram.mockResolvedValueOnce({ linked: false }).mockResolvedValueOnce({ linked: true });
  const recheck = vi.fn();
  window.addEventListener(SESSION_RECHECK, recheck);
  try {
    const { unmount } = render(
      <TelegramRequest.Provider value="ticket">
        <ExternalLoginButtons />
      </TelegramRequest.Provider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Войти через Яндекс ID' }));
    expect(openLink).toHaveBeenCalledOnce();
    expect(loginTelegram).not.toHaveBeenCalled();
    expect(onEvent).toHaveBeenCalledWith('activated', expect.any(Function));
    const activate = onEvent.mock.calls[0][1];
    activate();
    fireEvent(document, new Event('visibilitychange'));
    fireEvent.focus(window);
    await screen.findByText(/Привязка не найдена/);
    expect(loginTelegram).toHaveBeenCalledExactlyOnceWith('signed');
    expect(recheck).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Я подтвердил привязку'));
    await waitFor(() => expect(recheck).toHaveBeenCalledOnce());
    unmount();
    expect(offEvent).toHaveBeenCalledWith('activated', activate);
  } finally {
    window.removeEventListener(SESSION_RECHECK, recheck);
  }
});

it('rechecks after returning while a manual check is still pending', async () => {
  vi.stubGlobal('Telegram', { WebApp: { initData: 'signed', openLink: vi.fn() } });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(['Google'])));
  let finish!: () => void;
  loginTelegram
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = () => resolve({ linked: false });
      }),
    )
    .mockResolvedValueOnce({ linked: true });
  render(
    <TelegramRequest.Provider value="ticket">
      <ExternalLoginButtons />
    </TelegramRequest.Provider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Войти через Google' }));
  fireEvent.click(screen.getByText('Я подтвердил привязку'));
  vi.useFakeTimers();
  try {
    fireEvent.focus(window);
    await vi.advanceTimersByTimeAsync(300);
    expect(loginTelegram).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }

  finish();
  await waitFor(() => expect(loginTelegram).toHaveBeenCalledTimes(2));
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

    expect(screen.queryAllByRole('button')).toHaveLength(enabled.length);
    if (!enabled.includes('Google')) expect(screen.queryByText('Google')).toBeNull();
  },
);

it('keeps Telegram available when the other sign-in methods fail to load', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  get.mockResolvedValue({ data: [] });
  render(<ExternalLoginButtons link>{(webLink) => webLink ?? 'Mini App'}</ExternalLoginButtons>);
  await screen.findByRole('button', { name: 'Загрузить способы входа ещё раз' });
  expect(screen.getByRole('group', { name: 'Способы входа' }).textContent).toContain('Mini App');
});

it('uses Telegram web linking even when the other link statuses fail to load', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(['Telegram', 'Google'])));
  get.mockRejectedValue(new Error('offline'));
  post.mockRejectedValue(new Error('expired'));
  render(<ExternalLoginButtons link>{(webLink) => webLink}</ExternalLoginButtons>);
  await screen.findByRole('button', { name: 'Загрузить способы входа ещё раз' });
  fireEvent.click(await screen.findByRole('button', { name: 'Привязать Telegram' }));
  expect(post.mock.calls[0][0]).toBe('/user/external/Telegram/link');
  expect(screen.queryByText('Google')).toBeNull();
});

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
