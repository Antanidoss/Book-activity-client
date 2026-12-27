import { SERVER_ADDRESS } from 'api/instanceAxios';

export type FeedAvatar = {
  avatarUrl?: string | null;
  avatarDataBase64?: string | null;
};

export function feedAvatarSrc({ avatarUrl, avatarDataBase64 }: FeedAvatar) {
  if (avatarUrl?.startsWith('/api/feed/avatars/'))
    return (SERVER_ADDRESS?.replace(/\/$/, '') ?? '') + avatarUrl;

  return avatarDataBase64 ? 'data:image/png;base64,' + avatarDataBase64 : undefined;
}
