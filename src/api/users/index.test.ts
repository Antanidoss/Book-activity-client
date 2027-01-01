// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AxiosAdapter } from 'axios';
import { createElement } from 'react';
import { cleanup, render, screen } from '@testing-library/react';

const { showError } = vi.hoisted(() => ({ showError: vi.fn() }));
vi.mock('antd', () => ({ message: { error: showError } }));
vi.mock('../../query/apolloClient', () => ({ apolloClient: { clearStore: vi.fn() } }));

import { instanceAxios } from '../instanceAxios';
import { userApi } from './index';
import { FormErrorMessage } from '../../components/common/FormErrorMessage';

const originalAdapter = instanceAxios.defaults.adapter;
afterEach(() => {
  cleanup();
  instanceAxios.defaults.adapter = originalAdapter;
  document.documentElement.lang = 'en';
  localStorage.removeItem('language');
});

describe('Telegram', () => {
  it('ends the current session and signals other tabs only after successful unlinking', async () => {
    const ended = vi.fn();
    window.addEventListener('session-ended', ended);
    const requests: unknown[] = [];
    instanceAxios.defaults.adapter = async (config) => {
      requests.push([config.method, config.url, JSON.parse(config.data)]);
      if (requests.length === 1) throw new Error('offline');

      return { config, status: 204, statusText: 'No Content', headers: {}, data: null };
    };

    try {
      await expect(userApi.unlinkTelegram()).rejects.toThrow('offline');
      expect(ended).not.toHaveBeenCalled();
      await userApi.unlinkTelegram();
      expect(requests[1]).toEqual(['post', '/user/telegram/unlink', {}]);
      expect(ended).toHaveBeenCalledOnce();
      expect(localStorage.getItem('book-activity-session-changed')).toBeTruthy();
    } finally {
      window.removeEventListener('session-ended', ended);
      localStorage.removeItem('book-activity-session-changed');
    }
  });

  it('posts the unmodified launch data and accepts only an explicit linked result', async () => {
    const requests: unknown[] = [];
    instanceAxios.defaults.adapter = async (config) => {
      requests.push([config.method, config.url, JSON.parse(config.data), config.withCredentials]);

      return {
        config,
        status: 200,
        statusText: 'OK',
        headers: {},
        data: { linked: requests.length === 1 ? true : 'false' },
      };
    };

    expect(await userApi.loginTelegram('signed&hash=encoded%20value')).toEqual({ linked: true });
    expect(requests).toEqual([
      ['post', '/user/telegram/login', { initData: 'signed&hash=encoded%20value' }, true],
    ]);
    await expect(userApi.loginTelegram('other')).rejects.toThrow();
  });

  it.each([
    [1003, /откройте.*Telegram/i],
    [1017, /последний способ входа/i],
    [1013, /войдите.*5 минут/i],
    ['1013', /Что-то пошло не так/],
  ])('reports a safe linking error for code %s', async (errorCode, expected) => {
    instanceAxios.defaults.adapter = async (config) => {
      throw { config, response: { status: 400, data: { errorCode, message: 'sensitive' } } };
    };

    await expect(instanceAxios.post('/user/telegram/link', {})).rejects.toBeDefined();
    expect(showError).toHaveBeenLastCalledWith(expect.stringMatching(expected));
  });
});

describe('registration errors', () => {
  it.each([
    { errorCode: 99999, message: 'private server detail' },
    { errorCode: '1001', message: 'private server detail' },
    'private server detail',
    null,
  ])('shows a safe localized fallback for an unknown response: %s', async (data) => {
    document.documentElement.lang = 'ru';
    instanceAxios.defaults.adapter = (async () => {
      throw { response: { status: 400, data } };
    }) as AxiosAdapter;
    const result = await userApi.addUser(
      'Reader',
      'reader@example.com',
      'Password123!',
      '012345',
      undefined,
    );
    expect(result).toEqual({
      success: false,
      errorMessage: 'Something went wrong. Please try again.',
    });
  });

  it.each([
    [1001, 'An account with this email already exists.'],
    [1005, 'This nickname is already taken.'],
  ])('uses the localized client message for numeric code %s', async (errorCode, expected) => {
    document.documentElement.lang = 'ru';
    instanceAxios.defaults.adapter = (async () => {
      throw { response: { status: 400, data: { errorCode, message: 'private server detail' } } };
    }) as AxiosAdapter;
    const result = await userApi.addUser(
      'Reader',
      'reader@example.com',
      'Password123!',
      '012345',
      undefined,
    );
    expect(result).toEqual({ success: false, errorMessage: expected });
  });

  it('allows successful registration', async () => {
    instanceAxios.defaults.adapter = async (config) => ({
      config,
      status: 200,
      statusText: 'OK',
      headers: {},
      data: { success: true },
    });
    expect(
      await userApi.addUser('Reader', 'reader@example.com', 'Password123!', '012345', undefined),
    ).toEqual({ success: true, errorMessage: '' });
  });

  it('renders a structured registration error safely', async () => {
    instanceAxios.defaults.adapter = (async () => {
      throw {
        response: { status: 400, data: { errorCode: 99999, message: 'private server detail' } },
      };
    }) as AxiosAdapter;
    const result = await userApi.addUser(
      'Reader',
      'reader@example.com',
      'Password123!',
      '012345',
      undefined,
    );
    render(createElement(FormErrorMessage, { errorMessage: result.errorMessage }));
    expect(screen.getByText('Что-то пошло не так. Попробуйте ещё раз.')).toBeTruthy();
    expect(screen.queryByText('private server detail')).toBeNull();
  });
});

describe('sign-in errors', () => {
  it.each([1002, 4003])('shows a localized credentials error for server code %s', async (code) => {
    document.documentElement.lang = 'ru';
    showError.mockClear();
    instanceAxios.defaults.adapter = async (config) => ({
      config,
      status: 200,
      statusText: 'OK',
      headers: {},
      data: { success: false, errorCode: code, errorMessage: 'untrusted' },
    });
    const result = await userApi.auth('reader@example.com', 'invalid', false);
    expect(result.success).toBe(false);
    expect(result.errorMessage).toBe('Invalid email or password.');
    expect(showError).toHaveBeenLastCalledWith('Неверная почта или пароль.');
  });

  it.each([
    { success: false, errorMessage: 'private server detail' },
    { success: false, errorMessage: { message: 'private server detail' } },
    { success: false, errorCode: 99999, errorMessage: 'private server detail' },
  ])('uses a safe localized fallback for an unsuccessful response: %s', async (data) => {
    document.documentElement.lang = 'ru';
    instanceAxios.defaults.adapter = async (config) => ({
      config,
      status: 200,
      statusText: 'OK',
      headers: {},
      data,
    });
    const result = await userApi.auth('reader@example.com', 'invalid', false);
    expect(result.success).toBe(false);
    expect(result.errorMessage).toBe('Something went wrong. Please try again.');
    render(createElement(FormErrorMessage, { errorMessage: result.errorMessage }));
    expect(screen.queryByText('private server detail')).toBeNull();
  });
});
