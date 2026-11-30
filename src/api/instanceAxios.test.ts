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
  it('shows a generic message for an unsuccessful response', async () => {
    const { instanceAxios } = await import('./instanceAxios');
    const adapter: AxiosAdapter = async (config) => ({ data: { success: false }, status: 200, statusText: 'OK', headers: {}, config });
    await instanceAxios.get('/test', { adapter });
    expect(showError).toHaveBeenCalledOnce();
  });

  it('shows a message and keeps a network failure rejected', async () => {
    const { instanceAxios } = await import('./instanceAxios');
    const adapter: AxiosAdapter = async () => { throw new Error('network'); };
    await expect(instanceAxios.get('/test', { adapter })).rejects.toThrow('network');
    expect(showError).toHaveBeenCalledOnce();
  });

  it('does not show an error for a successful response', async () => {
    const { instanceAxios } = await import('./instanceAxios');
    const adapter: AxiosAdapter = async (config) => ({ data: { success: true }, status: 200, statusText: 'OK', headers: {}, config });
    await instanceAxios.get('/test', { adapter });
    expect(showError).not.toHaveBeenCalled();
  });
});
