import { afterEach, expect, it, vi } from 'vitest';
import { instanceAxios } from './instanceAxios';
import { userApi } from './users';
import { authorApi } from './bookAuthors';

vi.mock('antd', () => ({ message: { error: vi.fn() } }));
const adapter = instanceAxios.defaults.adapter;
afterEach(() => {
  instanceAxios.defaults.adapter = adapter;
});
it('sends an empty biography rather than the word undefined', async () => {
  instanceAxios.defaults.adapter = async (config) => {
    expect(config.data.get('description')).toBe('');

    return { config, status: 204, statusText: 'OK', headers: {}, data: '' };
  };

  await userApi.updateUser('Reader');
});
it('preserves special characters in author names', async () => {
  instanceAxios.defaults.adapter = async (config) => {
    const url = new URL(instanceAxios.getUri(config), 'https://example.test');
    expect(url.searchParams.get('firstName')).toBe('Ann #1');
    expect(url.searchParams.get('surname')).toBe('Smith&Jones+Co');

    return { config, status: 200, statusText: 'OK', headers: {}, data: { success: true } };
  };

  await authorApi.addAuthor('Ann #1', 'Smith&Jones+Co');
});
