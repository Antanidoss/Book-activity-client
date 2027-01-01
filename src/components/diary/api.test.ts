import { afterEach, expect, it, vi } from 'vitest';
import { instanceAxios } from 'api/instanceAxios';
import { prepareReadingStory } from './api';

vi.mock('antd', () => ({ message: { error: vi.fn() } }));

const baseURL = instanceAxios.defaults.baseURL;
afterEach(() => {
  instanceAxios.defaults.baseURL = baseURL;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('keeps the production proxy prefix in the Telegram media URL', async () => {
  vi.stubGlobal('location', new URL('https://book-activity.app/profile'));
  instanceAxios.defaults.baseURL = '/api';
  vi.spyOn(instanceAxios, 'post').mockResolvedValue({ data: { key: 'sample' } });
  const file = new File(['card'], 'month.png', { type: 'image/png' });

  await expect(prepareReadingStory(file, new AbortController().signal)).resolves.toBe(
    'https://book-activity.app/api/api/diary/month/story.png?key=sample',
  );
});
