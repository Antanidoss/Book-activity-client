import { instanceAxios } from '../instanceAxios';

export const bookNoteApi = {
  addBookNote(
    activeBookId: string,
    note: string,
    isQuote = false,
    location?: { quoteFileVersion: string; quoteLocation: string },
  ) {
    return instanceAxios.post('/bookNote/add', { activeBookId, note, isQuote, ...location });
  },
  deleteQuote(id: string) {
    return instanceAxios.delete(`/bookNote/${id}`);
  },
  addLike(id: string) {
    return instanceAxios.post(`/bookNote/${id}/like`);
  },
  removeLike(id: string) {
    return instanceAxios.delete(`/bookNote/${id}/like`);
  },
};
