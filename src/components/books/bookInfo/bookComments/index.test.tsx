// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  like: vi.fn(),
  dislike: vi.fn(),
  removeLike: vi.fn(),
  removeDislike: vi.fn(),
}));
vi.mock('@apollo/client', () => ({ useLazyQuery: () => [mocks.get] }));
vi.mock('query', () => ({ GET_BOOK_OPINIONS: {} }));
vi.mock('store', () => ({ userSelectors: {}, useAppSelector: () => true }));
vi.mock('common', () => ({ ROUT_PAGE_NAME: {} }));
vi.mock('commonComponents', () => ({ CustomSpin: () => <div>Loading</div> }));
vi.mock('api', () => ({
  bookOpinionApi: {
    addLike: mocks.like,
    addDislike: mocks.dislike,
    removeLike: mocks.removeLike,
    removeDislike: mocks.removeDislike,
  },
  isBadStatusCode: (status: number) => status > 204,
}));
vi.mock('react-router-dom', () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: '/book', search: '?bookId=book', hash: '' }),
  Link: ({ children }: any) => <span>{children}</span>,
}));
vi.mock('@ant-design/icons', () => ({
  UserOutlined: () => <span>Default avatar</span>,
  LikeTwoTone: () => <span>Liked</span>,
  LikeOutlined: () => <span>Like</span>,
  DislikeTwoTone: () => <span>Disliked</span>,
  DislikeOutlined: () => <span>Dislike</span>,
}));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  const List = Object.assign(
    ({ dataSource, renderItem }: any) => <div>{dataSource.map(renderItem)}</div>,
    {
      Item: Object.assign(({ children }: any) => <article>{children}</article>, {
        Meta: ({ avatar, title, description }: any) => (
          <div>
            {avatar}
            {title}
            {description}
          </div>
        ),
      }),
    },
  );

  return {
    List,
    Avatar: ({ src, icon }: any) => (src ? <img src={src} alt="avatar" /> : icon),
    Rate: () => <span>Rating</span>,
    Space: Box,
    Typography: { Title: Box },
    Button: ({ children, onClick, disabled, loading }: any) => (
      <button disabled={disabled || loading} onClick={onClick}>
        {children}
      </button>
    ),
    Pagination: ({ current, total, pageSize, onChange }: any) => (
      <button disabled={current * pageSize >= total} onClick={() => onChange(current + 1)}>
        Next page
      </button>
    ),
  };
});
import BookComments from './index';

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});
const opinion = (id: string) => ({
  id: 'review-' + id,
  user: { id, userName: id, avatarDataBase64: '' },
  bookId: 'book',
  grade: 5,
  description: `Review ${id}`,
  likesCount: 0,
  dislikesCount: 0,
  hasLike: false,
  hasDislike: false,
});
it('preserves both reactions when responses arrive in reverse order', async () => {
  mocks.get.mockResolvedValue({
    data: { bookOpinions: { items: [opinion('A'), opinion('B')], totalCount: 2 } },
  });
  let first!: (response: object) => void;
  let second!: (response: object) => void;
  mocks.like
    .mockReturnValueOnce(
      new Promise((done) => {
        first = done;
      }),
    )
    .mockReturnValueOnce(
      new Promise((done) => {
        second = done;
      }),
    );
  render(<BookComments bookId="book" />);
  await screen.findByText('Review A');
  const [a, b] = screen.getAllByRole('article');
  fireEvent.click(within(a).getByRole('button', { name: 'Like 0' }));
  fireEvent.click(within(b).getByRole('button', { name: 'Like 0' }));
  await act(async () => second({ status: 200 }));
  await act(async () => first({ status: 200 }));
  expect(within(a).getByRole('button', { name: 'Liked 1' })).toBeTruthy();
  expect(within(b).getByRole('button', { name: 'Liked 1' })).toBeTruthy();
});
it('blocks conflicting reactions while a request is pending and allows retry after failure', async () => {
  mocks.get.mockResolvedValue({ data: { bookOpinions: { items: [opinion('A')], totalCount: 1 } } });
  let reject!: (error: Error) => void;
  mocks.like.mockReturnValueOnce(
    new Promise((_, fail) => {
      reject = fail;
    }),
  );
  render(<BookComments bookId="book" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Like 0' }));
  expect((screen.getByRole('button', { name: 'Dislike 0' }) as HTMLButtonElement).disabled).toBe(
    true,
  );
  await act(async () => reject(new Error('offline')));
  expect((screen.getByRole('button', { name: 'Like 0' }) as HTMLButtonElement).disabled).toBe(
    false,
  );
});
it('loads reviews beyond the first eight', async () => {
  mocks.get.mockImplementation(({ variables }) =>
    Promise.resolve({
      data: {
        bookOpinions: { items: [opinion(variables.skip === 8 ? 'Ninth' : 'First')], totalCount: 9 },
      },
    }),
  );
  render(<BookComments bookId="book" />);
  await screen.findByText('Review First');
  fireEvent.click(screen.getByText('Next page'));
  expect(await screen.findByText('Review Ninth')).toBeTruthy();
});

it('returns to the last available review page when the list shrinks', async () => {
  let deleted = false;
  mocks.get.mockImplementation(({ variables }) => {
    if (variables.skip === 8) deleted = true;

    return Promise.resolve({
      data: {
        bookOpinions: {
          items: variables.skip === 8 ? [] : [opinion('Remaining')],
          totalCount: deleted ? 8 : 9,
        },
      },
    });
  });
  render(<BookComments bookId="book" />);
  await screen.findByText('Review Remaining');
  fireEvent.click(screen.getByText('Next page'));
  expect(await screen.findByText('Review Remaining')).toBeTruthy();
  expect(mocks.get.mock.lastCall?.[0].variables.skip).toBe(0);
});

it('returns to page one when all reviews disappear', async () => {
  let deleted = false;
  mocks.get.mockImplementation(({ variables }) => {
    if (variables.skip === 8) deleted = true;

    return Promise.resolve({
      data: {
        bookOpinions: {
          items: deleted ? [] : [opinion('First')],
          totalCount: deleted ? 0 : 9,
        },
      },
    });
  });
  render(<BookComments bookId="book" />);
  await screen.findByText('Review First');
  fireEvent.click(screen.getByText('Next page'));
  expect(await screen.findByText('Отзывов пока нет.')).toBeTruthy();
  expect(mocks.get.mock.lastCall?.[0].variables.skip).toBe(0);
});

it('retries the requested page after a loading error', async () => {
  mocks.get.mockImplementation(({ variables }) =>
    variables.skip === 8
      ? Promise.reject(new Error('offline'))
      : Promise.resolve({ data: { bookOpinions: { items: [opinion('First')], totalCount: 9 } } }),
  );
  render(<BookComments bookId="book" />);
  await screen.findByText('Review First');
  fireEvent.click(screen.getByText('Next page'));
  fireEvent.click(await screen.findByText('Повторить'));
  await screen.findByText('Повторить');
  expect(mocks.get.mock.lastCall?.[0].variables.skip).toBe(8);
});
it('switches and removes reactions without losing other readers counts', async () => {
  mocks.get.mockResolvedValue({
    data: {
      bookOpinions: {
        items: [{ ...opinion('A'), likesCount: 5, dislikesCount: 3 }],
        totalCount: 1,
      },
    },
  });
  for (const request of [mocks.like, mocks.dislike, mocks.removeLike, mocks.removeDislike])
    request.mockResolvedValue({ status: 200 });
  render(<BookComments bookId="book" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Like 5' }));
  await screen.findByRole('button', { name: 'Liked 6' });
  expect(mocks.like).toHaveBeenCalledWith('book', 'A', 'review-A');
  fireEvent.click(screen.getByRole('button', { name: 'Dislike 3' }));
  await screen.findByRole('button', { name: 'Disliked 4' });
  expect(screen.getByRole('button', { name: 'Like 5' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Disliked 4' }));
  await screen.findByRole('button', { name: 'Dislike 3' });
  fireEvent.click(screen.getByRole('button', { name: 'Like 5' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Liked 6' }));
  expect(await screen.findByRole('button', { name: 'Like 5' })).toBeTruthy();
});

it('shows an image when present and a default avatar when absent', async () => {
  const withAvatar = opinion('A');
  withAvatar.user.avatarDataBase64 = 'AQID';
  mocks.get.mockResolvedValue({
    data: { bookOpinions: { items: [withAvatar, opinion('B')], totalCount: 2 } },
  });
  render(<BookComments bookId="book" />);
  await screen.findByText('Review A');
  expect((screen.getByRole('img', { name: 'avatar' }) as HTMLImageElement).src).toBe(
    'data:image/png;base64,AQID',
  );
  expect(screen.getByText('Default avatar')).toBeTruthy();
});

it('shows an empty reviews message when the book has no reviews', async () => {
  mocks.get.mockResolvedValue({ data: { bookOpinions: { items: [], totalCount: 0 } } });
  render(<BookComments bookId="book" />);
  expect(await screen.findByText('Отзывов пока нет.')).toBeTruthy();
});

it('shows the rating above the review and reactions below it', async () => {
  mocks.get.mockResolvedValue({ data: { bookOpinions: { items: [opinion('A')], totalCount: 1 } } });
  render(<BookComments bookId="book" />);
  const review = await screen.findByText('Review A');
  const rating = screen.getByText('Rating');
  const like = screen.getByRole('button', { name: 'Like 0' });
  expect(review.tagName).toBe('P');
  expect(rating.compareDocumentPosition(review) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(review.compareDocumentPosition(like) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
