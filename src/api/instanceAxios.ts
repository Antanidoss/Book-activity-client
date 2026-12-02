import { translate } from 'app/language';
import axios from 'axios';
import { message } from 'antd';
import { endSession } from '../session';

export const SERVER_ADDRESS = import.meta.env.VITE_SERVER_ADDRESS;
export const instanceAxios = axios.create({
  withCredentials: true,
  baseURL: SERVER_ADDRESS,
});

instanceAxios.interceptors.response.use(
  (response) => {
    if (response.data?.success === false) {
      message.error(translate("Something went wrong. Please try again."));
    }
    return response;
  },
  (error) => {
    if (error.response?.status === 401) {
      if (error.config?.url !== '/user/getCurrentUser') endSession();
    } else if (error.response?.status === 403) {
      message.error(translate("You do not have permission to perform this action."));
    } else if (error.response?.status === 429) {
      message.error(translate("Too many attempts. Please try again later."));
    } else {
      message.error(translate("Something went wrong. Please try again."));
    }
    return Promise.reject(error);
  },
);

export type ResponseType<D = {}> = {
  result: D;
  success: boolean;
  errorMessage: string;
};

export const isBadStatusCode = (status: number) => {
  return status > 204;
};
