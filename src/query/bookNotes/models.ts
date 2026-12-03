export type GetLastBookNotesType = {
  bookNotes: {
    items: Array<{
      id: string;
      note: string;
      activeBook: {
        book: {
          id: string;
          title: string;
        };
      };
    }>;
  };
};
