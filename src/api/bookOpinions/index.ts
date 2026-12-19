import { instanceAxios } from '../instanceAxios';

function reactionUrl(action: string, bookId: string, userIdOpinion: string, opinionId: string) {
  return `/bookOpinion/${action}?bookId=${bookId}&userIdOpinion=${userIdOpinion}&opinionId=${opinionId}`;
}

export const bookOpinionApi = {
  update(bookId: string, grade: number, description: string) {
    return instanceAxios.post('/bookOpinion/add', { bookId, grade, description });
  },
  edit(id: string, grade: number, description: string) {
    return instanceAxios.put(`/bookOpinion/${id}`, { grade, description });
  },
  remove(id: string) {
    return instanceAxios.delete(`/bookOpinion/${id}`);
  },
  addLike(bookId: string, userIdOpinion: string, opinionId: string) {
    return instanceAxios.post(reactionUrl('addLike', bookId, userIdOpinion, opinionId));
  },
  addDislike(bookId: string, userIdOpinion: string, opinionId: string) {
    return instanceAxios.post(reactionUrl('addDislike', bookId, userIdOpinion, opinionId));
  },
  removeLike(bookId: string, userIdOpinion: string, opinionId: string) {
    return instanceAxios.delete(reactionUrl('removeLike', bookId, userIdOpinion, opinionId));
  },
  removeDislike(bookId: string, userIdOpinion: string, opinionId: string) {
    return instanceAxios.delete(reactionUrl('removeDislike', bookId, userIdOpinion, opinionId));
  },
};
