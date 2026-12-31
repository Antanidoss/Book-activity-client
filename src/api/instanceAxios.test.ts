import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AxiosAdapter } from 'axios';

const { showError } = vi.hoisted(() => ({ showError: vi.fn() }));
vi.mock('antd', () => ({ message: { error: showError } }));
vi.mock('query', () => ({ apolloClient: { defaultContext: {} } }));

beforeAll(() => {
  vi.stubGlobal('localStorage', { getItem: () => null });
});
beforeEach(() => showError.mockClear());

describe('REST errors', () => {
  it('rejects cancelled requests without showing an error notification', async () => {
    const { instanceAxios } = await import('./instanceAxios');
    const controller = new AbortController();
    controller.abort();
    await expect(instanceAxios.get('/test', { signal: controller.signal })).rejects.toMatchObject({
      code: 'ERR_CANCELED',
    });
    expect(showError).not.toHaveBeenCalled();
  });

  it('maps paper book errors to local messages', async () => {
    const { apiErrorKey } = await import('./instanceAxios');
    expect(apiErrorKey({ errorCode: 4101 })).toBe(
      'Enter a positive page count and a whole page number from zero to the total.',
    );
    expect(apiErrorKey({ errorCode: 4102 })).toBe(
      'Check the saved book and its current page, then try again.',
    );
    expect(apiErrorKey({ errorCode: 4103 })).toBe('Book not found.');
  });

  it.each([
    [1016, 'PNG или JPEG'],
    [4104, 'Прогресс чтения изменился'],
    [4204, 'название полки'],
    [4205, 'Полка больше недоступна'],
    [4206, 'не больше 10 личных полок'],
    [4207, 'Список полок изменился'],
    [4201, 'цели чтения'],
    [4202, 'Завершите сеанс'],
    [4203, 'дату'],
    [4020, 'хотя бы одно поле'],
    [4021, 'Заявка уже обработана'],
    [4022, 'Книга больше недоступна'],
    [4023, 'Проверьте данные книги'],
    [4024, 'Книга уже добавлена'],
    [4028, 'Текст отзыва необязателен'],
    [4029, 'Отзыв недоступен'],
    [4031, 'Аккаунт изменился'],
  ] as const)('localizes request error %s', async (errorCode, expected) => {
    const { apiErrorMessage } = await import('./instanceAxios');
    expect(apiErrorMessage({ errorCode })).toContain(expected);
  });

  it.each([
    [4026, 'Введите название книги длиной до 100 символов.'],
    [4027, 'Введите описание книги длиной до 5000 символов.'],
  ])('localizes catalog field validation code %i', async (errorCode, message) => {
    const { apiErrorMessage } = await import('./instanceAxios');
    expect(apiErrorMessage({ errorCode })).toBe(message);
  });

  it('localizes a stale catalog selection', async () => {
    const { apiErrorMessage } = await import('./instanceAxios');
    expect(apiErrorMessage({ errorCode: 4019 })).toBe('Выберите авторов и категории заново.');
  });

  it('localizes a duplicate catalog title', async () => {
    const { apiErrorMessage } = await import('./instanceAxios');
    expect(apiErrorMessage({ errorCode: 4025 })).toBe(
      'Книга с таким названием уже есть в каталоге.',
    );
  });

  it('maps nickname errors to local messages', async () => {
    const { apiErrorKey } = await import('./instanceAxios');
    expect(apiErrorKey({ errorCode: 1005 })).toBe('This nickname is already taken.');
    expect(apiErrorKey({ errorCode: 1006 })).toBe(
      'Use 3 to 40 Latin letters, numbers or underscores for your nickname.',
    );
  });
  it('maps invalid private notes and categories to safe messages', async () => {
    const { apiErrorKey } = await import('./instanceAxios');
    expect(apiErrorKey({ errorCode: 4007 })).toBe(
      'Shorten the post text or simplify its formatting.',
    );
    expect(apiErrorKey({ errorCode: 4008 })).toBe('Choose a non-empty file of up to 5 MB.');
    expect(apiErrorKey({ errorCode: 4009 })).toBe('Unsupported format. Choose a PNG or JPG image.');
    expect(apiErrorKey({ errorCode: 4010 })).toBe(
      'Choose up to four different badges you have earned.',
    );
    expect(apiErrorKey({ errorCode: 4011 })).toBe(
      'The image cannot be read. Export it again as PNG or JPG.',
    );
    expect(apiErrorKey({ errorCode: 4012 })).toBe('Insert up to 20 images in the post text.');
    expect(apiErrorKey({ errorCode: 4014 })).toBe(
      'Enter a one-line post title of up to 200 characters.',
    );
    expect(apiErrorKey({ errorCode: 4015 })).toBe(
      'Use up to 500 characters for the optional feed excerpt.',
    );
    expect(apiErrorKey({ errorCode: 4016 })).toBe('Select up to 20 available books again.');
    expect(apiErrorKey({ errorCode: 4017 })).toBe(
      'The server could not process this image. Try again or export another copy.',
    );
    expect(apiErrorKey({ errorCode: 4018 })).toBe(
      'This post has changed. Reload the page before editing it again.',
    );
    expect(apiErrorKey({ errorCode: 4005 })).toBe('Enter a valid note or position.');
    expect(apiErrorKey({ errorCode: 4006 })).toBe(
      'Enter a valid category of up to 100 characters.',
    );
  });
  it('localizes invalid author names without exposing server text', async () => {
    const { apiErrorKey } = await import('./instanceAxios');
    expect(apiErrorKey({ errorCode: 4004, message: 'untrusted' })).toBe(
      'Enter an author first name and surname, each up to 50 characters.',
    );
  });
  it('localizes invalid credentials without using server text', async () => {
    const { apiErrorMessage } = await import('./instanceAxios');
    expect(apiErrorMessage({ errorCode: 4003, message: 'untrusted' })).toBe(
      'Неверная почта или пароль.',
    );
  });
  it('ignores server text for unknown errors', async () => {
    vi.stubGlobal('document', { documentElement: { lang: 'ru' } });
    const { instanceAxios } = await import('./instanceAxios');
    const unknown: AxiosAdapter = async () => {
      throw { response: { status: 400, data: { errorCode: 99999, message: 'untrusted' } } };
    };

    await expect(
      instanceAxios.post('/bookNote/add', null, { adapter: unknown }),
    ).rejects.toBeDefined();
    expect(showError).toHaveBeenLastCalledWith('Что-то пошло не так. Попробуйте ещё раз.');
    vi.unstubAllGlobals();
  });

  it('localizes an invalid note and ignores diagnostic server text', async () => {
    vi.stubGlobal('document', { documentElement: { lang: 'ru' } });
    const { instanceAxios } = await import('./instanceAxios');
    const invalid: AxiosAdapter = async () => {
      throw { response: { status: 400, data: { errorCode: 4002, message: 'untrusted' } } };
    };

    await expect(
      instanceAxios.post('/bookNote/add', null, { adapter: invalid }),
    ).rejects.toBeDefined();
    expect(showError).toHaveBeenLastCalledWith('Введите текст заметки от 1 до 3000 символов.');
    vi.unstubAllGlobals();
  });

  it('shows a generic message for an unsuccessful response', async () => {
    const { instanceAxios } = await import('./instanceAxios');
    const adapter: AxiosAdapter = async (config) => ({
      data: { success: false },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });
    await instanceAxios.get('/test', { adapter });
    expect(showError).toHaveBeenCalledOnce();
  });

  it('shows a localized message for an unsuccessful response with a known code', async () => {
    const { instanceAxios } = await import('./instanceAxios');
    const adapter: AxiosAdapter = async (config) => ({
      data: { success: false, errorCode: 4003 },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });
    await instanceAxios.get('/test', { adapter });
    expect(showError).toHaveBeenCalledWith('Неверная почта или пароль.');
  });

  it('shows a message and keeps a network failure rejected', async () => {
    const { instanceAxios } = await import('./instanceAxios');
    const adapter: AxiosAdapter = async () => {
      throw new Error('network');
    };

    await expect(instanceAxios.get('/test', { adapter })).rejects.toThrow('network');
    expect(showError).toHaveBeenCalledOnce();
  });

  it('shows a localized code and never displays server text', async () => {
    const { instanceAxios } = await import('./instanceAxios');
    vi.stubGlobal('document', { documentElement: { lang: 'ru' } });
    const duplicate: AxiosAdapter = async () => {
      throw { response: { status: 400, data: { errorCode: 1001, errorMessage: 'server secret' } } };
    };

    await expect(instanceAxios.get('/test', { adapter: duplicate })).rejects.toBeDefined();
    expect(showError).toHaveBeenCalledWith('Пользователь с такой почтой уже существует.');
    const unknown: AxiosAdapter = async () => {
      throw { response: { status: 400, data: 'server secret' } };
    };

    await expect(instanceAxios.get('/test', { adapter: unknown })).rejects.toBeDefined();
    expect(showError).toHaveBeenLastCalledWith('Что-то пошло не так. Попробуйте ещё раз.');
    vi.unstubAllGlobals();
  });

  it('does not show an error for a successful response', async () => {
    const { instanceAxios } = await import('./instanceAxios');
    const adapter: AxiosAdapter = async (config) => ({
      data: { success: true },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    });
    await instanceAxios.get('/test', { adapter });
    expect(showError).not.toHaveBeenCalled();
  });

  it('does not end a restored session on a late 401 from an anonymous request', async () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const ended = vi.fn();
    target.addEventListener('session-ended', ended);
    const { instanceAxios } = await import('./instanceAxios');
    await expect(
      instanceAxios.get('/api/feed/guest', {
        withCredentials: false,
        adapter: async (config) => {
          throw { config, response: { status: 401 } };
        },
      }),
    ).rejects.toBeDefined();
    expect(ended).not.toHaveBeenCalled();
  });

  it('ends the session on 401 but keeps it on 403', async () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const ended = vi.fn();
    target.addEventListener('session-ended', ended);
    const { instanceAxios } = await import('./instanceAxios');
    const denied: AxiosAdapter = async () => {
      throw { response: { status: 403 } };
    };

    await expect(instanceAxios.get('/private', { adapter: denied })).rejects.toBeDefined();
    expect(ended).not.toHaveBeenCalled();
    const expired: AxiosAdapter = async () => {
      throw { response: { status: 401 } };
    };

    await expect(instanceAxios.get('/private', { adapter: expired })).rejects.toBeDefined();
    expect(ended).toHaveBeenCalledOnce();
  });

  it('ignores an old 401 after a successful sign-in while cache clearing is pending', async () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const ended = vi.fn();
    target.addEventListener('session-ended', ended);
    const { instanceAxios } = await import('./instanceAxios');
    const { userApi } = await import('./users');
    const { apolloClient } = await import('../query/apolloClient');
    let fail!: () => void;
    let initialGeneration: number | undefined;
    let release!: () => void;
    const original = instanceAxios.defaults.adapter;
    instanceAxios.defaults.adapter = async (config) => {
      if (config.url === '/old')
        return new Promise((_, reject) => {
          initialGeneration = (config as typeof config & { sessionGeneration?: number })
            .sessionGeneration;
          fail = () => reject({ config, response: { status: 401 } });
        });

      return {
        config,
        status: 200,
        statusText: 'OK',
        headers: {},
        data: { success: true, result: { id: 'new' } },
      };
    };

    const clear = vi.spyOn(apolloClient, 'clearStore').mockReturnValue(
      new Promise((resolve) => {
        release = () => resolve([]);
      }),
    );
    try {
      const old = instanceAxios.get('/old').catch(() => {});
      await vi.waitFor(() => expect(fail).toBeDefined());
      const login = userApi.auth('reader@example.com', 'password', false);
      await vi.waitFor(() => expect(release).toBeDefined());
      expect((await import('../session')).getSessionGeneration()).not.toBe(initialGeneration);
      fail();
      await old;
      expect(ended).not.toHaveBeenCalled();
      release();
      await login;
    } finally {
      clear.mockRestore();
      instanceAxios.defaults.adapter = original;
    }
  });

  it('does not complete an old sign-in after the session changes during cache clearing', async () => {
    vi.stubGlobal('window', new EventTarget());
    const { instanceAxios } = await import('./instanceAxios');
    const { userApi } = await import('./users');
    const { apolloClient } = await import('../query/apolloClient');
    const { endSession } = await import('../session');
    const original = instanceAxios.defaults.adapter;
    instanceAxios.defaults.adapter = async (config) => ({
      config,
      status: 200,
      statusText: 'OK',
      headers: {},
      data: { success: true, result: { userId: 'one' } },
    });
    let release!: () => void;
    const clear = vi.spyOn(apolloClient, 'clearStore').mockReturnValue(
      new Promise((resolve) => {
        release = () => resolve([]);
      }),
    );
    try {
      const login = userApi.auth('reader@example.com', 'password', false);
      await vi.waitFor(() => expect(release).toBeDefined());
      endSession();
      release();
      expect((await login).success).toBe(false);
    } finally {
      clear.mockRestore();
      instanceAxios.defaults.adapter = original;
    }
  });

  it('does not complete sign-in when the session changes before the response', async () => {
    vi.stubGlobal('window', new EventTarget());
    const { instanceAxios } = await import('./instanceAxios');
    const { userApi } = await import('./users');
    const { endSession } = await import('../session');
    const original = instanceAxios.defaults.adapter;
    let release!: () => void;
    instanceAxios.defaults.adapter = (config) =>
      new Promise((resolve) => {
        release = () =>
          resolve({
            config,
            status: 200,
            statusText: 'OK',
            headers: {},
            data: { success: true, result: { userId: 'one' } },
          });
      });
    try {
      const login = userApi.auth('reader@example.com', 'password', false);
      await vi.waitFor(() => expect(release).toBeDefined());
      endSession();
      release();
      expect((await login).success).toBe(false);
    } finally {
      instanceAxios.defaults.adapter = original;
    }
  });

  it('rechecks the current session without ending or navigating after an old logout', async () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const ended = vi.fn();
    const rechecked = vi.fn();
    target.addEventListener('session-ended', ended);
    target.addEventListener('session-recheck', rechecked);
    const { instanceAxios } = await import('./instanceAxios');
    const { userApi } = await import('./users');
    const { advanceSessionGeneration } = await import('../session');
    const original = instanceAxios.defaults.adapter;
    let release!: () => void;
    instanceAxios.defaults.adapter = (config) =>
      config.url === '/user/logout'
        ? new Promise((resolve) => {
            release = () =>
              resolve({ config, status: 204, statusText: 'OK', headers: {}, data: null });
          })
        : Promise.resolve({
            config,
            status: 200,
            statusText: 'OK',
            headers: {},
            data: { success: true, result: { id: 'new' } },
          });
    try {
      const logout = userApi.logout();
      await vi.waitFor(() => expect(release).toBeDefined());
      advanceSessionGeneration();
      release();
      expect(await logout).toBe(false);
      expect(ended).not.toHaveBeenCalled();
      expect(rechecked).toHaveBeenCalledOnce();
    } finally {
      instanceAxios.defaults.adapter = original;
    }
  });

  it('completes a current logout normally', async () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const ended = vi.fn();
    target.addEventListener('session-ended', ended);
    const { instanceAxios } = await import('./instanceAxios');
    const { userApi } = await import('./users');
    const original = instanceAxios.defaults.adapter;
    instanceAxios.defaults.adapter = async (config) => ({
      config,
      status: 204,
      statusText: 'OK',
      headers: {},
      data: null,
    });
    try {
      expect(await userApi.logout()).toBe(true);
      expect(ended).toHaveBeenCalledOnce();
    } finally {
      instanceAxios.defaults.adapter = original;
    }
  });
});
