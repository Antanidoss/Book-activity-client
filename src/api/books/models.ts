export type AddBook = {
  title: string;
  description: string;
  isbn?: string;
  image: Blob;
  authorIds: Array<string>;
  categoryIds: Array<string>;
};
