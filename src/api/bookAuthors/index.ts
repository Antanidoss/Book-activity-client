import { instanceAxios } from '../instanceAxios';
import { ResponseType } from '../instanceAxios';

export const authorApi = {
  addAuthor(firstName: string, surname: string) {
    return instanceAxios
      .post<ResponseType<string>>('/author/add', undefined, { params: { firstName, surname } })
      .then((r) => r.data);
  },
};
