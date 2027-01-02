import { translate } from 'app/language';
import axios from 'axios';
import { message } from 'antd';
import { endSession, getSessionGeneration } from '../session';

export const telegramLinkExpired =
  'Войдите в Book Activity заново и привяжите Telegram в течение 5 минут.';
export const SERVER_ADDRESS = import.meta.env.VITE_SERVER_ADDRESS;
export const instanceAxios = axios.create({
  withCredentials: true,
  baseURL: SERVER_ADDRESS,
});

export const apiErrorKey = (data: unknown): string => {
  const code =
    typeof data === 'object' && data !== null && 'errorCode' in data ? data.errorCode : undefined;
  if (code === 1001) return 'An account with this email already exists.';
  if (code === 1002) return 'Invalid email or password.';
  if (code === 1003) return 'Could not complete external sign-in. Please try again.';
  if (code === 1004)
    return 'Sign in with your existing account, then link this provider in Settings.';
  if (code === 1005) return 'This nickname is already taken.';
  if (code === 1006) return 'Use 3 to 40 Latin letters, numbers or underscores for your nickname.';
  if (code === 1007) return 'Enter a valid email address.';
  if (code === 1008) return 'This reset link is invalid or has expired. Request a new one.';
  if (code === 1009) return 'Choose a password of at least 12 characters.';
  if (code === 1010) return 'The code is incorrect or expired. Try again or request a new code.';
  if (code === 1011) return 'Wait one minute before requesting another code.';
  if (code === 1012) return 'Could not send the code. Please try again later.';
  if (code === 1013) return 'Sign out and sign in again with your provider to change your email.';
  if (code === 1014) return 'Confirm your Yandex email';
  if (code === 1015) return 'Enter a different email address.';
  if (code === 1016) return 'Choose a valid PNG or JPEG avatar up to 5 MB and 2048 × 2048 pixels.';
  if (code === 1017) return 'Нельзя отвязать последний способ входа. Сначала подключите другой.';
  if (code === 4002) return 'Enter note text from 1 to 3000 characters.';
  if (code === 4003) return 'Invalid email or password.';
  if (code === 4004) return 'Enter an author first name and surname, each up to 50 characters.';
  if (code === 4005) return 'Enter a valid note or position.';
  if (code === 4007) return 'Shorten the post text or simplify its formatting.';
  if (code === 4008) return 'Choose a non-empty file of up to 5 MB.';
  if (code === 4009) return 'Unsupported format. Choose a PNG or JPG image.';
  if (code === 4204) return 'Enter a shelf name of up to 100 characters on one line.';
  if (code === 4206) return 'You can create up to 10 personal shelves.';
  if (code === 4207) return 'Your shelves changed. Refresh and try again.';
  if (code === 4205) return 'This shelf is no longer available.';
  if (code === 4201) return 'Check your reading goals.';
  if (code === 4202)
    return 'Finish the timer and check the book is complete before starting again.';
  if (code === 4203) return 'Check the book and choose today or a future date.';
  if (code === 4101)
    return 'Enter a positive page count and a whole page number from zero to the total.';
  if (code === 4102) return 'Check the saved book and its current page, then try again.';
  if (code === 4103) return 'Book not found.';
  if (code === 4105) return 'Public edition unavailable.';
  if (code === 4104) return 'Reading progress has changed. Check the book and try again.';
  if (code === 4010) return 'Choose up to four different badges you have earned.';
  if (code === 4011) return 'The image cannot be read. Export it again as PNG or JPG.';
  if (code === 4012) return 'Insert up to 20 images in the post text.';
  if (code === 4014) return 'Enter a one-line post title of up to 200 characters.';
  if (code === 4015) return 'Use up to 500 characters for the optional feed excerpt.';
  if (code === 4016) return 'Select up to 20 available books again.';
  if (code === 4017)
    return 'The server could not process this image. Try again or export another copy.';
  if (code === 4018) return 'This post has changed. Reload the page before editing it again.';
  if (code === 4020)
    return 'Проверьте название, автора и ISBN. Укажите хотя бы одно поле. Если указан ISBN, он должен быть корректным.';
  if (code === 4021) return 'Заявка уже обработана. Обновите список заявок.';
  if (code === 4022) return 'Книга больше недоступна. Выберите другую книгу.';
  if (code === 4023) return 'Проверьте данные книги, обложку, выбранных авторов и категории.';
  if (code === 4024)
    return 'Книга с таким названием уже есть в каталоге. Выберите «Книга уже добавлена» в списке заявок.';
  if (code === 4006) return 'Enter a valid category of up to 100 characters.';
  if (code === 4025) return 'A book with this title already exists.';
  if (code === 4019) return 'Select the authors and categories again.';
  if (code === 4026) return 'Enter a book title of up to 100 characters.';
  if (code === 4028)
    return 'Укажите оценку от 0 до 5. Текст отзыва необязателен, до 1000 символов.';
  if (code === 4029) return 'Отзыв недоступен. Обновите страницу.';
  if (code === 4031) return 'Аккаунт изменился. Обновите страницу перед публикацией.';
  if (code === 4301) return 'Проверьте содержание истории и время публикации.';
  if (code === 4302) return 'История недоступна.';
  if (code === 4303) return 'История уже изменена. Обновите её перед сохранением.';
  if (code === 4027) return 'Enter a book description of up to 5000 characters.';

  return 'Something went wrong. Please try again.';
};

export const apiErrorMessage = (data: unknown): string => translate(apiErrorKey(data));

instanceAxios.interceptors.request.use((config) => {
  (config as typeof config & { sessionGeneration?: number }).sessionGeneration =
    getSessionGeneration();

  return config;
});

instanceAxios.interceptors.response.use(
  (response) => {
    if (response.data?.success === false) {
      message.error(apiErrorMessage(response.data));
    }

    return response;
  },
  (error) => {
    if (axios.isCancel(error)) return Promise.reject(error);

    if (error.response?.status === 401) {
      const requestSession = error.config?.sessionGeneration;
      if (
        error.config?.withCredentials !== false &&
        error.config?.url !== '/user/getCurrentUser' &&
        (requestSession === undefined || requestSession === getSessionGeneration())
      )
        endSession();
    } else if (
      error.config?.url === '/api/diary/month/story' ||
      error.config?.url === '/api/stories' ||
      (error.config?.method === 'get' && error.config.url?.startsWith('/api/stories/'))
    ) {
      // Background refreshes stay silent. The viewer and card dialog show errors inline.
      return Promise.reject(error);
    } else if (error.response?.status === 403) {
      message.error(translate('You do not have permission to perform this action.'));
    } else if (error.response?.status === 429) {
      message.error(translate('Too many attempts. Please try again later.'));
    } else if (
      error.config?.url?.startsWith('/user/telegram/') &&
      error.config.url !== '/user/telegram/register' &&
      error.response?.data?.errorCode === 1003
    ) {
      message.error('Не удалось подтвердить аккаунт. Заново откройте Book Activity в Telegram.');
    } else if (
      error.config?.url === '/user/telegram/link' &&
      error.response?.data?.errorCode === 1013
    ) {
      message.error(telegramLinkExpired);
    } else {
      message.error(apiErrorMessage(error.response?.data));
    }

    return Promise.reject(error);
  },
);

export type ResponseType<D = unknown> = {
  result: D;
  success: boolean;
  errorCode?: number;
};

export const isBadStatusCode = (status: number) => {
  return status > 204;
};
