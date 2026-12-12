// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AxiosAdapter } from 'axios';
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const { showError } = vi.hoisted(() => ({ showError: vi.fn() }));
vi.mock('antd', () => ({ message: { error: showError } }));
vi.mock('../../query/apolloClient', () => ({ apolloClient: { clearStore: vi.fn() } }));

import { instanceAxios } from '../instanceAxios';
import { userApi } from './index';
import { FormErrorMessage } from '../../components/common/FormErrorMessage';
import { LanguageProvider, useLanguage } from '../../app/language';

const originalAdapter = instanceAxios.defaults.adapter;
afterEach(() => {
  cleanup();
  instanceAxios.defaults.adapter = originalAdapter;
  document.documentElement.lang = 'en';
  localStorage.removeItem('language');
});

describe('registration errors', () => {
  it.each([
    { errorCode: 99999, message: 'private server detail' },
    { errorCode: '4001', message: 'private server detail' },
    'private server detail',
    null,
  ])('shows a safe localized fallback for an unknown response: %s', async (data) => {
    document.documentElement.lang = 'ru';
    instanceAxios.defaults.adapter = (async () => {
      throw { response: { status: 400, data } };
    }) as AxiosAdapter;
    const result = await userApi.addUser('Reader', 'reader@example.com', 'Password123!', undefined);
    expect(result).toEqual({
      success: false,
      errorMessage: 'Something went wrong. Please try again.',
    });
  });

  it.each([
    [4001, 'Select a non-empty image.'],
    [4002, 'Enter note text from 1 to 3000 characters.'],
  ])('uses the localized client message for numeric code %s', async (errorCode, expected) => {
    document.documentElement.lang = 'ru';
    instanceAxios.defaults.adapter = (async () => {
      throw { response: { status: 400, data: { errorCode, message: 'private server detail' } } };
    }) as AxiosAdapter;
    const result = await userApi.addUser('Reader', 'reader@example.com', 'Password123!', undefined);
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
      await userApi.addUser('Reader', 'reader@example.com', 'Password123!', undefined),
    ).toEqual({ success: true, errorMessage: '' });
  });

  it('renders a structured registration error safely', async () => {
    instanceAxios.defaults.adapter = (async () => {
      throw {
        response: { status: 400, data: { errorCode: 99999, message: 'private server detail' } },
      };
    }) as AxiosAdapter;
    const result = await userApi.addUser('Reader', 'reader@example.com', 'Password123!', undefined);
    render(createElement(FormErrorMessage, { errorMessage: result.errorMessage }));
    expect(screen.getByText('Something went wrong. Please try again.')).toBeTruthy();
    expect(screen.queryByText('private server detail')).toBeNull();
  });

  it('updates an existing registration error when the user changes language', async () => {
    document.documentElement.lang = 'ru';
    localStorage.setItem('language', 'ru');
    instanceAxios.defaults.adapter = (async () => {
      throw {
        response: { status: 400, data: { errorCode: 99999, message: 'private server detail' } },
      };
    }) as AxiosAdapter;
    const result = await userApi.addUser('Reader', 'reader@example.com', 'Password123!', undefined);
    const Switch = () => {
      const { setLanguage } = useLanguage();

      return createElement('button', { onClick: () => setLanguage('en') }, 'English');
    };

    render(
      createElement(LanguageProvider, {
        children: createElement(
          'div',
          null,
          createElement(FormErrorMessage, { errorMessage: result.errorMessage }),
          createElement(Switch),
        ),
      }),
    );
    expect(screen.getByText('Что-то пошло не так. Попробуйте ещё раз.')).toBeTruthy();
    fireEvent.click(screen.getByText('English'));
    expect(screen.getByText('Something went wrong. Please try again.')).toBeTruthy();
  });
});

describe('sign-in errors', () => {
  it('updates an existing sign-in error when the user changes language', async () => {
    document.documentElement.lang = 'ru';
    localStorage.setItem('language', 'ru');
    instanceAxios.defaults.adapter = async (config) => ({
      config,
      status: 200,
      statusText: 'OK',
      headers: {},
      data: { success: false, errorCode: 4003 },
    });
    const result = await userApi.auth('reader@example.com', 'invalid', false);
    const Switch = () => {
      const { setLanguage } = useLanguage();

      return createElement('button', { onClick: () => setLanguage('en') }, 'English');
    };

    render(
      createElement(LanguageProvider, {
        children: createElement(
          'div',
          null,
          createElement(FormErrorMessage, { errorMessage: result.errorMessage }),
          createElement(Switch),
        ),
      }),
    );
    expect(screen.getByText('Неверная почта или пароль.')).toBeTruthy();
    fireEvent.click(screen.getByText('English'));
    expect(screen.getByText('Invalid email or password.')).toBeTruthy();
  });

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
