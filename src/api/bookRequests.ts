import { instanceAxios } from './instanceAxios';

export type RequestDetails = { title?: string; author?: string; isbn?: string };
export type BookRequest = RequestDetails & { id: string; submittedAt: string };
export type RequestPage = { items: BookRequest[]; hasMore: boolean };

export const bookRequests = {
  submit(details: RequestDetails) {
    return instanceAxios.post('/book-requests', details);
  },
  async pending(skip: number) {
    const response = await instanceAxios.get<RequestPage>('/book-requests', { params: { skip } });

    return response.data;
  },
  useExisting(id: string, bookId: string) {
    return instanceAxios.post(`/book-requests/${id}/existing/${bookId}`);
  },
};
