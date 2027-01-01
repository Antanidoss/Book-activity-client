// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { message } from 'antd';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  add: vi.fn(),
  update: vi.fn(),
  selectedFile: vi.fn(),
  authors: vi.fn(),
  categories: vi.fn(),
}));
vi.mock('api', () => ({ bookApi: { addBook: mocks.add, updateBook: mocks.update } }));
vi.mock('@apollo/client', () => ({
  useLazyQuery: (query: string) => [query === 'authors' ? mocks.authors : mocks.categories],
}));
vi.mock('query', () => ({ GET_AUTHORS_BY_NAME: 'authors', GET_CATEGORIES_BY_TITLE: 'categories' }));
vi.mock('commonComponents', () => ({ UploadImage: () => null }));
vi.mock('../addCategory', () => ({ default: () => null }));
vi.mock('antd/es/input/TextArea', () => ({ default: () => null }));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  const Form = Object.assign(
    ({ children, onFinish, initialValues }: any) => (
      <form
        aria-label="book form"
        onSubmit={(e) => {
          e.preventDefault();
          onFinish({
            title: 'Заголовок',
            description: 'Описание',
            authors: [{ value: 'a' }],
            categories: initialValues?.categories ?? [{ value: 'c' }],
            image: { file: { originFileObj: mocks.selectedFile() } },
          });
        }}
      >
        {children}
      </form>
    ),
    { useForm: () => [{}], Item: Box },
  );

  return {
    Form,
    Button: ({ children, loading }: any) => (
      <button type="submit" disabled={loading}>
        {children}
      </button>
    ),
    Col: Box,
    Row: Box,
    Space: Box,
    Input: () => null,
    Select: ({ onSearch, options, notFoundContent }: any) => (
      <div>
        <input aria-label="search options" onChange={(e) => onSearch(e.target.value)} />
        {options.map((option: any) => (
          <span key={option.value}>{option.label}</span>
        ))}
        {notFoundContent}
      </div>
    ),
    Spin: () => <span>Loading options</span>,
    Typography: { Paragraph: Box, Title: Box },
    message: { success: vi.fn(), error: vi.fn() },
  };
});

it.each(['authors', 'categories'] as const)(
  'reports %s search errors and succeeds on retry',
  async (kind) => {
    const query = mocks[kind];
    query
      .mockResolvedValueOnce({ error: new Error('offline') })
      .mockResolvedValueOnce({ data: { [kind]: { items: [] } } });
    render(<AddBook />);
    vi.useFakeTimers();
    const search = screen.getAllByLabelText('search options')[kind === 'authors' ? 0 : 1];
    fireEvent.change(search, { target: { value: 'first' } });
    await act(async () => vi.advanceTimersByTimeAsync(800));
    expect(screen.getByText('Не удалось загрузить варианты. Повторите поиск.')).toBeTruthy();
    fireEvent.change(search, { target: { value: 'retry' } });
    await act(async () => vi.advanceTimersByTimeAsync(800));
    expect(query).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('Не удалось загрузить варианты. Повторите поиск.')).toBeNull();
  },
);

it.each(['authors', 'categories'] as const)(
  'reports missing %s search data as an error',
  async (kind) => {
    mocks[kind].mockResolvedValueOnce({ data: undefined });
    render(<AddBook />);
    vi.useFakeTimers();
    fireEvent.change(screen.getAllByLabelText('search options')[kind === 'authors' ? 0 : 1], {
      target: { value: 'missing' },
    });
    await act(async () => vi.advanceTimersByTimeAsync(800));
    expect(screen.getByText('Не удалось загрузить варианты. Повторите поиск.')).toBeTruthy();
  },
);

it.each(['authors', 'categories'] as const)(
  'does not treat partial %s results with an error as success',
  async (kind) => {
    mocks[kind].mockResolvedValueOnce({
      error: new Error('partial failure'),
      data: { [kind]: { items: [] } },
    });
    render(<AddBook />);
    vi.useFakeTimers();
    fireEvent.change(screen.getAllByLabelText('search options')[kind === 'authors' ? 0 : 1], {
      target: { value: 'partial' },
    });
    await act(async () => vi.advanceTimersByTimeAsync(800));
    expect(screen.getByText('Не удалось загрузить варианты. Повторите поиск.')).toBeTruthy();
  },
);
import AddBook from './index';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.clearAllMocks();
});

it('leaves the duplicate-title notification to the HTTP client', async () => {
  mocks.add.mockRejectedValueOnce({
    isAxiosError: true,
    response: { status: 400, data: { errorCode: 4018 } },
  });
  render(<AddBook />);
  await act(async () => {
    fireEvent.submit(screen.getByRole('form', { name: 'book form' }));
  });
  expect(mocks.add).toHaveBeenCalledOnce();
  expect(message.error).not.toHaveBeenCalled();
});

const existingBook = {
  id: 'book',
  title: 'Old',
  description: 'Old',
  coverUrl: '/api/books/book/cover?v=1',
  isDescriptionMachineTranslated: false,
  isWanted: false,
  isActiveBook: false,
  hasOpinion: false,
  averageRating: 0,
  bookOpinionsCount: 0,
  bookAuthors: [],
  bookCategories: [],
};

it('sends the newly selected cover bytes when editing a book with a cover URL', async () => {
  mocks.selectedFile.mockReturnValueOnce(new File(['abc'], 'new.png', { type: 'image/png' }));
  render(<AddBook book={existingBook} />);
  fireEvent.submit(screen.getByRole('form', { name: 'book form' }));
  await waitFor(() => expect(mocks.update).toHaveBeenCalledOnce());
  expect(mocks.update.mock.calls[0][0]).toMatchObject({ bookId: 'book', image: 'YWJj' });
});

it.each(['add', 'update'])(
  'ignores repeated %s submissions and permits retry after failure',
  async (mode) => {
    const request = mode === 'add' ? mocks.add : mocks.update;
    let reject!: (error: Error) => void;
    request
      .mockReturnValueOnce(
        new Promise((_, fail) => {
          reject = fail;
        }),
      )
      .mockResolvedValueOnce({});
    render(<AddBook book={mode === 'update' ? existingBook : undefined} />);
    const form = screen.getByRole('form', { name: 'book form' });
    fireEvent.submit(form);
    fireEvent.submit(form);
    expect(request).toHaveBeenCalledTimes(1);
    if (mode === 'update') {
      expect(request.mock.calls[0][0].categoryIds).toBeUndefined();
      expect(request.mock.calls[0][0].image).toBeUndefined();
    }

    reject(new Error('offline'));
    await waitFor(() =>
      expect(
        (
          screen.getByRole('button', {
            name: mode === 'update' ? 'Сохранить изменения' : 'Добавить книгу',
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(false),
    );
    fireEvent.submit(form);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  },
);
