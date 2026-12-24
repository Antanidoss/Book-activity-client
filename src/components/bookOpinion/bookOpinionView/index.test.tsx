// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ query: vi.fn(), userId: 'user' as string | undefined }));
vi.mock('@apollo/client', () => ({ useLazyQuery: () => [mocks.query] }));
vi.mock('api', () => ({ bookOpinionApi: {}, isBadStatusCode: () => false }));
vi.mock('query', () => ({ GET_BOOK_OPINION_BY_USER_ID: {} }));
vi.mock('store', () => ({
  userSelectors: { userId: () => mocks.userId },
  useAppSelector: () => mocks.userId,
}));
vi.mock('commonComponents', () => ({ CustomSpin: () => <span>Loading review</span> }));
import BookOpinionView from './index';

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }),
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  mocks.userId = 'user';
});

it('shows an error when the review cannot be loaded', async () => {
  mocks.query.mockResolvedValue({ error: new Error('unavailable') });
  render(<BookOpinionView bookId="book" trigger={<button>Посмотреть отзыв</button>} />);
  fireEvent.click(screen.getByRole('button', { name: 'Посмотреть отзыв' }));
  expect(await screen.findByText('Не удалось загрузить отзыв.')).toBeTruthy();
  expect(screen.queryByText('Loading review')).toBeNull();
});

it('shows a rating without an empty text box', async () => {
  mocks.query.mockResolvedValue({
    data: {
      bookOpinions: { items: [{ description: '', grade: 4, likesCount: 1, dislikesCount: 0 }] },
    },
  });
  render(<BookOpinionView bookId="book" onClose={vi.fn()} />);
  expect(await screen.findAllByRole('radio')).toHaveLength(5);
  expect(screen.queryByRole('textbox')).toBeNull();
});

it('retries after closing and reopening the review', async () => {
  mocks.query.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    data: {
      bookOpinions: {
        items: [{ description: 'A thoughtful book', grade: 4, likesCount: 1, dislikesCount: 0 }],
      },
    },
  });
  render(<BookOpinionView bookId="book" trigger={<button>Посмотреть отзыв</button>} />);
  fireEvent.click(screen.getByRole('button', { name: 'Посмотреть отзыв' }));
  expect(await screen.findByText('Не удалось загрузить отзыв.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Отмена' }));
  fireEvent.click(screen.getByRole('button', { name: 'Посмотреть отзыв' }));
  expect(await screen.findByDisplayValue('A thoughtful book')).toBeTruthy();
});

it('ignores a late response from a previous opening', async () => {
  let resolveOld!: (value: unknown) => void;
  mocks.query
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    )
    .mockResolvedValueOnce({
      data: {
        bookOpinions: {
          items: [{ description: 'New review', grade: 4, likesCount: 0, dislikesCount: 0 }],
        },
      },
    });
  render(<BookOpinionView bookId="book" trigger={<button>Посмотреть отзыв</button>} />);
  fireEvent.click(screen.getByRole('button', { name: 'Посмотреть отзыв' }));
  fireEvent.click(screen.getByRole('button', { name: 'Отмена' }));
  fireEvent.click(screen.getByRole('button', { name: 'Посмотреть отзыв' }));
  expect(await screen.findByDisplayValue('New review')).toBeTruthy();
  await act(async () =>
    resolveOld({
      data: {
        bookOpinions: {
          items: [{ description: 'Old review', grade: 1, likesCount: 0, dislikesCount: 0 }],
        },
      },
    }),
  );
  expect(screen.queryByDisplayValue('Old review')).toBeNull();
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('New review');
});

it('loads the new user and book and ignores the old response', async () => {
  let resolveOld!: (value: unknown) => void;
  mocks.query
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
    )
    .mockResolvedValueOnce({
      data: {
        bookOpinions: {
          items: [{ description: 'New review', grade: 4, likesCount: 0, dislikesCount: 0 }],
        },
      },
    });
  const view = render(
    <BookOpinionView bookId="first" trigger={<button>Посмотреть отзыв</button>} />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Посмотреть отзыв' }));
  expect(mocks.query).toHaveBeenCalledTimes(1);
  mocks.userId = 'other';
  view.rerender(<BookOpinionView bookId="second" trigger={<button>Посмотреть отзыв</button>} />);
  expect(await screen.findByDisplayValue('New review')).toBeTruthy();
  expect(mocks.query).toHaveBeenCalledTimes(2);
  expect(mocks.query).toHaveBeenLastCalledWith({
    variables: { bookId: 'second', userId: 'other' },
  });
  await act(async () =>
    resolveOld({
      data: {
        bookOpinions: {
          items: [{ description: 'Old review', grade: 1, likesCount: 0, dislikesCount: 0 }],
        },
      },
    }),
  );
  expect(screen.queryByDisplayValue('Old review')).toBeNull();
});

it('does not expose the previous review or query it after sign-out', async () => {
  mocks.query.mockResolvedValue({
    data: {
      bookOpinions: {
        items: [{ description: 'Private context', grade: 4, likesCount: 0, dislikesCount: 0 }],
      },
    },
  });
  const view = render(
    <BookOpinionView bookId="book" trigger={<button>Посмотреть отзыв</button>} />,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Посмотреть отзыв' }));
  expect(await screen.findByDisplayValue('Private context')).toBeTruthy();
  mocks.userId = undefined;
  view.rerender(<BookOpinionView bookId="book" trigger={<button>Посмотреть отзыв</button>} />);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(mocks.query).toHaveBeenCalledTimes(1);
});
