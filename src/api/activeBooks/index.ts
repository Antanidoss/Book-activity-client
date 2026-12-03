import { instanceAxios } from 'api';

export const activeBookApi = {
  removeActiveBook(activeBookId: string) {
    return instanceAxios.delete(`/activeBook/remove?activeBookId=${activeBookId}`);
  },
};
