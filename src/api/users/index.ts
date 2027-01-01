import { apiErrorKey, instanceAxios, ResponseType } from '../instanceAxios';
import { apolloClient } from '../../query/apolloClient';
import { endSession, getSessionGeneration, notifyOtherTabs, recheckSession } from '../../session';
import { AuthUser, GetCurrentUser } from './models';

function finishSignOut(generation: number) {
  if (generation === getSessionGeneration()) {
    endSession();
    notifyOtherTabs();

    return true;
  }

  notifyOtherTabs();
  recheckSession();

  return false;
}

export const userApi = {
  async unlinkExternal(provider: 'Google' | 'Yandex') {
    const generation = getSessionGeneration();
    await instanceAxios.post(`/user/external/${provider}/unlink`, {});

    return finishSignOut(generation);
  },
  async unlinkTelegram() {
    const generation = getSessionGeneration();
    await instanceAxios.post('/user/telegram/unlink', {});

    return finishSignOut(generation);
  },
  registerTelegram(nonce: string) {
    return instanceAxios.post<void>('/user/telegram/register', { nonce });
  },
  async loginTelegram(initData: string, createAccount?: boolean) {
    const { data } = await instanceAxios.post<{
      linked: boolean;
      telegram?: string;
      browserRequest?: string;
    }>('/user/telegram/login', {
      initData,
      createAccount,
    });

    if (typeof data?.linked !== 'boolean') throw new Error('Invalid Telegram login response');

    return data;
  },
  auth(email: string, password: string, rememberMe: boolean) {
    const generation = getSessionGeneration();

    return instanceAxios
      .post<ResponseType<AuthUser>>('/user/authentication', { email, password, rememberMe })
      .then(async (r) => {
        if (!r.data.success) return { ...r.data, errorMessage: apiErrorKey(r.data) };
        if (r.data.success && r.data.result) {
          if (generation !== getSessionGeneration())
            return { ...r.data, success: false, errorMessage: apiErrorKey(undefined) };
          notifyOtherTabs();
          const loginGeneration = getSessionGeneration();
          await apolloClient.clearStore();
          if (loginGeneration !== getSessionGeneration())
            return { ...r.data, success: false, errorMessage: apiErrorKey(undefined) };
        }

        return { ...r.data, errorMessage: apiErrorKey(r.data) };
      });
  },
  requestRegistrationCode(email: string) {
    return instanceAxios.post<void>('/user/email/registration', { email });
  },
  requestEmailChange(email: string, password?: string) {
    return instanceAxios.post<void>('/user/email/change', { email, password });
  },
  async confirmEmailChange(email: string, code: string) {
    const generation = getSessionGeneration();
    await instanceAxios.post<void>('/user/email/confirm', { email, code });
    if (generation !== getSessionGeneration()) {
      recheckSession();

      return false;
    }

    endSession();
    notifyOtherTabs();

    return true;
  },
  verifyYandexEmail(code?: string) {
    return instanceAxios.post<void>('/user/email/yandex', { code });
  },
  requestPasswordReset(email: string) {
    return instanceAxios.post<void>('/user/password/forgot', { email });
  },
  resetPassword(userId: string, token: string, password: string) {
    return instanceAxios.post<void>('/user/password/reset', { userId, token, password });
  },
  getCurrentUser() {
    return instanceAxios
      .get<ResponseType<GetCurrentUser>>('/user/getCurrentUser')
      .then((r) => r.data);
  },
  async logout() {
    const generation = getSessionGeneration();
    await instanceAxios.post('/user/logout');

    return finishSignOut(generation);
  },
  addUser(
    userName: string,
    email: string,
    password: string,
    verificationCode: string,
    avatarImage: File | undefined,
    firstName = '',
    lastName = '',
  ) {
    const formData = new FormData();
    formData.append('nickname', userName);
    formData.append('name', firstName);
    formData.append('lastName', lastName);
    formData.append('email', email);
    formData.append('password', password);
    formData.append('verificationCode', verificationCode);

    if (avatarImage !== undefined) {
      formData.append('avatarImage', avatarImage);
    }

    return instanceAxios
      .post<ResponseType>('/user/add', formData)
      .then(() => ({ success: true, errorMessage: '' }))
      .catch((error) => ({ success: false, errorMessage: apiErrorKey(error.response?.data) }));
  },
  subscribeToUser(userId: string) {
    return instanceAxios.put(`/user/subscribeUser?subscribedUserId=${userId}`);
  },
  unsubscribeUser(userId: string) {
    return instanceAxios.delete(`/user/unsubscribe?unsubscribedUserId=${userId}`);
  },
  updateFavoriteCategories(ids: string[]) {
    return instanceAxios.put('/user/favorite-categories', ids);
  },
  updateUser(
    userName: string,
    description?: string,
    avatarImage?: File,
    firstName = '',
    lastName = '',
  ) {
    const formData = new FormData();
    formData.append('nickname', userName);
    formData.append('name', firstName);
    formData.append('lastName', lastName);
    formData.append('description', description ?? '');
    if (avatarImage) formData.append('avatarImage', avatarImage);

    return instanceAxios.put<ResponseType>('/user/update', formData);
  },
};

export * from './models';
