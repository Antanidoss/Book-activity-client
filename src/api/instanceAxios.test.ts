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

  it('ends the session on 401 but keeps it on 403', async () => {
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    const ended = vi.fn();
    target.addEventListener('session-ended', ended);
    const { instanceAxios } = await import('./instanceAxios');
    const denied: AxiosAdapter = async () => { throw { response: { status: 403 } }; };
    await expect(instanceAxios.get('/private', { adapter: denied })).rejects.toBeDefined();
    expect(ended).not.toHaveBeenCalled();
    const expired: AxiosAdapter = async () => { throw { response: { status: 401 } }; };
    await expect(instanceAxios.get('/private', { adapter: expired })).rejects.toBeDefined();
    expect(ended).toHaveBeenCalledOnce();
  });
});
