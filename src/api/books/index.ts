import { instanceAxios } from '../instanceAxios';
import { AddBook } from './models';

export const bookApi = {
  addCategory(title: string) {
    return instanceAxios
      .post<{ id: string; title: string }>('/category/add', { title })
      .then((r) => r.data);
  },
  updateBook(book: {
    bookId: string;
    title: string;
    description: string;
    isbn?: string;
    authorIds: string[];
    categoryIds?: string[];
    image?: string;
  }) {
    return instanceAxios.put('/book/update', book);
  },
  addBook(addBookModel: AddBook, requestId?: string) {
    const formData = new FormData();
    formData.append('title', addBookModel.title);
    formData.append('description', addBookModel.description);
    if (addBookModel.isbn) formData.append('isbn', addBookModel.isbn);
    formData.append('image', addBookModel.image);

    addBookModel.authorIds.forEach((authorId, index) => {
      formData.append(`authorIds[${index}]`, authorId);
    });

    addBookModel.categoryIds.forEach((categoryId, index) => {
      formData.append(`categoryIds[${index}]`, categoryId);
    });

    return instanceAxios.post(
      requestId ? `/book-requests/${requestId}/create` : '/book/add',
      formData,
    );
  },
};

export * from './models';
