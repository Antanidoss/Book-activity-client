import { instanceAxios } from '../instanceAxios';

export const bookNoteApi = {
  addBookNote(activeBookId: string, note: string) {
    return instanceAxios.post('/bookNote/add', { activeBookId, note });
  },
};
