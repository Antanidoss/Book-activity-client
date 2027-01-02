import { instanceAxios } from 'api';

export type ReaderState = {
  version: string;
  fileName: string;
  bookTitle?: string;
  position: string | null;
  positionVersion: string;
  progressRestorePending?: boolean;
  readingNumber?: number;
};
export type ReaderNote = {
  id: string;
  version: string;
  text: string;
  fileVersion: string | null;
  position: string | null;
  updatedAt: string;
};
export type ReaderFile = {
  data: ArrayBuffer;
  range?: {
    length: number;
    read: (begin: number, end: number, signal: AbortSignal) => Promise<ArrayBuffer>;
  };
};
const pdfChunkSize = 512 * 1024;
const base = (id: string) => `/api/reader/${encodeURIComponent(id)}`;
const shelfParams = (shelfIds?: string[]) => ({
  params: { shelfIds },
  paramsSerializer: { indexes: null },
});

export const readerApi = {
  paper: async (bookId: string, totalPages: number, currentPage: number, shelfIds?: string[]) =>
    (
      await instanceAxios.post<{ activeBookId: string }>(
        '/api/reader/paper',
        { bookId, totalPages, currentPage },
        shelfParams(shelfIds),
      )
    ).data,
  updatePaperPage: async (id: string, currentPage: number, expectedUpdate: string) =>
    instanceAxios.put(`/api/reader/paper/${encodeURIComponent(id)}/page`, currentPage, {
      headers: { 'Content-Type': 'application/json' },
      params: { expectedUpdate },
    }),
  completeReading: (id: string, expectedUpdate: string) =>
    instanceAxios.put(`${base(id)}/complete`, JSON.stringify(expectedUpdate), {
      headers: { 'Content-Type': 'application/json' },
    }),
  publicEdition: async (bookId: string, shelfIds?: string[]) =>
    (
      await instanceAxios.post<{ activeBookId: string }>('/api/reader/public', bookId, {
        ...shelfParams(shelfIds),
        headers: { 'Content-Type': 'application/json' },
      })
    ).data,
  completed: async (bookId: string, shelfIds?: string[]) =>
    (
      await instanceAxios.post<{ activeBookId: string }>('/api/reader/completed', bookId, {
        ...shelfParams(shelfIds),
        headers: { 'Content-Type': 'application/json' },
      })
    ).data,
  create: async (bookId: string, file: File, shelfIds?: string[]) => {
    const body = new FormData();
    body.append('bookId', bookId);
    body.append('file', file);

    return (
      await instanceAxios.post<{ activeBookId: string }>('/api/reader', body, shelfParams(shelfIds))
    ).data;
  },
  state: async (id: string) => {
    const response = await instanceAxios.get<ReaderState>(`${base(id)}/position`, {
      validateStatus: (status) => status === 404 || (status >= 200 && status < 300),
    });

    return response.status === 404 ? null : response.data;
  },
  file: async (id: string, version: string, pdf: boolean): Promise<ReaderFile> => {
    const request = (begin: number, end: number, signal?: AbortSignal) =>
      instanceAxios.get<ArrayBuffer>(`${base(id)}/file`, {
        responseType: 'arraybuffer',
        params: { version },
        headers: pdf ? { Range: `bytes=${begin}-${end - 1}` } : undefined,
        signal,
      });
    const first = await request(0, pdfChunkSize);
    const { data } = first;
    if (first.status === 200) return { data };
    const length = Number(/^bytes 0-\d+\/(\d+)$/.exec(first.headers['content-range'])?.[1]);
    if (
      !pdf ||
      first.status !== 206 ||
      !Number.isSafeInteger(length) ||
      length <= 0 ||
      data.byteLength !== Math.min(length, pdfChunkSize) ||
      first.headers['content-range'] !== `bytes 0-${data.byteLength - 1}/${length}`
    )
      throw new Error('Invalid PDF range');
    if (data.byteLength === length) return { data };

    return {
      data,
      range: {
        length,
        async read(begin, end, signal) {
          const part = await request(begin, end, signal);
          if (
            part.status !== 206 ||
            part.data.byteLength !== end - begin ||
            part.headers['content-range'] !== `bytes ${begin}-${end - 1}/${length}`
          )
            throw new Error('Invalid PDF range');

          return part.data;
        },
      },
    };
  },
  upload: async (id: string, file: File) => {
    const body = new FormData();
    body.append('file', file);

    return instanceAxios.post(`${base(id)}/file`, body, { params: { createOnly: true } });
  },
  deleteFile: async (id: string, version: string) =>
    instanceAxios.delete(base(id) + '/file', { params: { version } }),
  position: async (
    id: string,
    state: ReaderState & { sessionId?: string },
    position: string,
    fraction: number,
  ) => {
    const response = await instanceAxios.put<{ positionVersion: string }>(
      `${base(id)}/position`,
      {
        fileVersion: state.version,
        sessionId: state.sessionId,
        positionVersion: state.positionVersion,
        position,
        fraction,
        page: position.startsWith('page:') ? Number(position.slice(5)) : undefined,
      },
      {
        ...(state.sessionId && { adapter: 'fetch', fetchOptions: { keepalive: true } }),
        validateStatus: (status) => status === 409 || (status >= 200 && status < 300),
      },
    );

    return response.status === 409 ? null : response.data;
  },
  notes: async (id: string) => (await instanceAxios.get<ReaderNote[]>(`${base(id)}/notes`)).data,
  addNote: async (id: string, text: string, version: string | null, position: string | null) =>
    instanceAxios.post(`${base(id)}/notes`, { text, fileVersion: version, position }),
  updateNote: async (id: string, note: ReaderNote, text: string) =>
    instanceAxios.put(`${base(id)}/notes/${note.id}`, {
      text,
      version: note.version,
      fileVersion: note.fileVersion,
      position: note.position,
    }),
  deleteNote: async (id: string, noteId: string, version: string) =>
    instanceAxios.delete(`${base(id)}/notes/${noteId}`, { params: { version } }),
};
