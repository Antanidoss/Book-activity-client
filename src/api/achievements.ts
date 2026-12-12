import { instanceAxios } from './instanceAxios';

export type ProfileAchievementsData = {
  earnedIds: string[];
  featuredIds: string[];
};

function readCollection(data: ProfileAchievementsData) {
  if (!Array.isArray(data?.earnedIds) || !Array.isArray(data.featuredIds)) {
    throw new Error('Invalid achievement collection');
  }

  return data;
}

export const achievementsApi = {
  async get(userId: string) {
    const { data } = await instanceAxios.get<ProfileAchievementsData>(
      `/api/achievements/${encodeURIComponent(userId)}`,
    );

    return readCollection(data);
  },
  async setFeatured(ids: string[]) {
    const { data } = await instanceAxios.put<ProfileAchievementsData>(
      '/api/achievements/featured',
      {
        ids,
      },
    );

    return readCollection(data);
  },
};
