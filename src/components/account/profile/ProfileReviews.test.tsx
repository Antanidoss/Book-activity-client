// @vitest-environment jsdom
import { ConfigProvider } from 'antd';
import { useQuery } from '@apollo/client';
import { MockedProvider } from '@apollo/client/testing';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  GET_PROFILE_REVIEWS,
  GET_BOOK_OPINIONS,
  GET_BOOK_OPINION_BY_USER_ID,
  GetBookOpinionByUserId,
} from 'query/bookOpinions';
import BookComments from 'components/books/bookInfo/bookComments';
import ProfileReviews from './ProfileReviews';

const api = vi.hoisted(() => ({ edit: vi.fn(), remove: vi.fn() }));
vi.mock('api', () => ({ bookOpinionApi: api, isBadStatusCode: (status: number) => status > 204 }));
vi.mock('store', () => ({
  userSelectors: { userId: 'id' },
  useAppSelector: (key: string) => (key === 'id' ? 'me' : true),
}));
vi.mock('commonComponents', () => ({ CustomSpin: () => null }));
vi.mock('query', async () => import('query/bookOpinions'));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

const review = (n: number) => ({
  id: 'r' + n,
  bookId: 'b' + n,
  bookTitle: 'Книга ' + n,
  bookCoverUrl: n === 5 ? '/api/books/b5/cover?v=1' : null,
  bookOpenLibraryCoverId: null,
  grade: 4.5,
  description: 'Отзыв ' + n,
});

function page(userId: string, skip: number, numbers: number[], totalCount = 5) {
  return {
    request: { query: GET_PROFILE_REVIEWS, variables: { userId, skip, take: 4 } },
    result: { data: { profileReviews: { totalCount, items: numbers.map(review) } } },
  };
}

const menu = 'Действия с отзывом';

function OpenBookStatistics({ bookId }: { bookId: string }) {
  const { data } = useQuery<GetBookOpinionByUserId>(GET_BOOK_OPINION_BY_USER_ID, {
    variables: { userId: 'me', bookId },
  });

  return (
    <output>
      {bookId} — {data?.bookOpinions.items[0]?.description ?? 'нет отзыва'}
    </output>
  );
}

function statistics(n: number) {
  return {
    request: { query: GET_BOOK_OPINION_BY_USER_ID, variables: { userId: 'me', bookId: 'b' + n } },
    result: {
      data: {
        bookOpinions: {
          items: [{ ...review(n), user: { id: 'me' }, likesCount: 1, dislikesCount: 0 }],
        },
      },
    },
  };
}

it('loads four linked reviews at a time without exposing actions on another profile', async () => {
  render(
    <MemoryRouter>
      <MockedProvider mocks={[page('other', 0, [5, 4, 3, 2]), page('other', 4, [1])]}>
        <ProfileReviews userId="other" />
      </MockedProvider>
    </MemoryRouter>,
  );
  expect((await screen.findByRole('link', { name: 'Книга 5' })).getAttribute('href')).toBe(
    '/book?bookId=b5',
  );
  expect(screen.getByAltText('Книга 5').getAttribute('src')).toContain(
    '/api/books/b5/cover-300-1.webp',
  );
  expect(screen.getAllByText(/^Отзыв \d$/)).toHaveLength(4);
  expect(screen.queryByRole('button', { name: menu })).toBeNull();
  fireEvent.click(screen.getByText('Загрузить ещё'));
  await screen.findByText('Отзыв 1');
  expect(screen.getAllByText(/^Отзыв \d$/)).toHaveLength(5);
  expect(screen.queryByText('Загрузить ещё')).toBeNull();
});

it('reloads from the beginning when a new review shifts the next page', async () => {
  render(
    <MemoryRouter>
      <MockedProvider
        mocks={[
          page('other', 0, [5, 4, 3, 2]),
          page('other', 4, [2, 1], 6),
          page('other', 0, [6, 5, 4, 3], 6),
          page('other', 4, [2, 1], 6),
        ]}
      >
        <ProfileReviews userId="other" />
      </MockedProvider>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByText('Загрузить ещё'));
  await screen.findByText('Отзыв 6');
  fireEvent.click(screen.getByText('Загрузить ещё'));
  await screen.findByText('Отзыв 1');
  expect(screen.getAllByText(/^Отзыв \d$/)).toHaveLength(6);
  expect(screen.queryByText('Загрузить ещё')).toBeNull();
});

it('loads remaining reviews when the last visible one is deleted', async () => {
  api.remove.mockResolvedValue({ status: 200 });
  render(
    <MemoryRouter>
      <MockedProvider mocks={[page('me', 0, [2], 2), page('me', 0, [1], 1)]}>
        <ProfileReviews userId="me" />
      </MockedProvider>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole('button', { name: menu }));
  fireEvent.click(await screen.findByRole('menuitem', { name: /Удалить/ }));
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', { name: 'Удалить' }),
  );
  await screen.findByText('Отзыв 1');
  expect(screen.queryByText('Отзывов пока нет.')).toBeNull();
});

it('lets the author clear the text and keep the rating', async () => {
  api.edit.mockResolvedValue({ status: 200 });
  render(
    <MemoryRouter>
      <MockedProvider mocks={[page('me', 0, [5], 1)]}>
        <ProfileReviews userId="me" />
      </MockedProvider>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole('button', { name: menu }));
  fireEvent.click(await screen.findByText('Редактировать'));
  fireEvent.change(await screen.findByDisplayValue('Отзыв 5'), { target: { value: '' } });
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(api.edit).toHaveBeenCalledWith('r5', 4.5, ''));
  expect(screen.queryByText('Отзыв 5')).toBeNull();
});

it('keeps an unsuccessful edit open, saves the retry and continues from the offset after deletion', async () => {
  const changed = vi.fn();
  api.edit.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ status: 200 });
  api.remove.mockResolvedValue({ status: 200 });
  render(
    <MemoryRouter>
      <MockedProvider
        mocks={[page('me', 0, [5, 4, 3, 2]), page('me', 3, [1], 4), statistics(5), statistics(4)]}
      >
        <ConfigProvider theme={{ token: { motion: false } }}>
          <OpenBookStatistics bookId="b5" />
          <OpenBookStatistics bookId="b4" />
          <ProfileReviews userId="me" onChanged={changed} />
        </ConfigProvider>
      </MockedProvider>
    </MemoryRouter>,
  );
  fireEvent.click((await screen.findAllByRole('button', { name: menu }))[0]);
  expect(await screen.findByText('b4 — Отзыв 4')).toBeTruthy();
  fireEvent.click(await screen.findByText('Редактировать'));
  const text = await screen.findByDisplayValue('Отзыв 5');
  fireEvent.change(text, { target: { value: 'Новый текст' } });
  fireEvent.click(screen.getByText('Сохранить'));
  await waitFor(() => expect(api.edit).toHaveBeenCalledWith('r5', 4.5, 'Новый текст'));
  expect(screen.getByDisplayValue('Новый текст')).toBeTruthy();
  expect(changed).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Сохранить'));
  expect(await screen.findByText('Новый текст', { selector: 'p' })).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: menu })[1]);
  fireEvent.click(await screen.findByRole('menuitem', { name: /Удалить/ }));
  const confirm = await screen.findByRole('dialog', { name: 'Удалить отзыв?' });
  expect(api.remove).not.toHaveBeenCalled();
  fireEvent.click(within(confirm).getByRole('button', { name: 'Удалить' }));
  await waitFor(() => expect(screen.queryByText('Отзыв 4')).toBeNull());
  expect(api.remove).toHaveBeenCalledWith('r4');
  expect(changed).toHaveBeenCalledTimes(2);
  expect(await screen.findByText('b4 — нет отзыва')).toBeTruthy();
  expect(screen.getByText('b5 — Новый текст')).toBeTruthy();
  fireEvent.click(screen.getByText('Загрузить ещё'));
  await screen.findByText('Отзыв 1');
  expect(screen.getByText('Новый текст')).toBeTruthy();
  expect(screen.queryByText('Загрузить ещё')).toBeNull();
});

it('only offers the author menu on the signed-in reader’s review on a book page', async () => {
  const onChanged = vi.fn();
  const items = ['other', 'me'].map((id, n) => ({
    ...review(n),
    bookId: 'book',
    user: { id, userName: id, avatarDataBase64: null },
    hasLike: false,
    hasDislike: false,
    likesCount: 0,
    dislikesCount: 0,
  }));
  api.remove.mockResolvedValue({ status: 200 });
  render(
    <MemoryRouter>
      <MockedProvider
        mocks={[
          {
            request: { query: GET_BOOK_OPINIONS, variables: { bookId: 'book', skip: 0, take: 8 } },
            result: { data: { bookOpinions: { totalCount: 2, items } } },
          },
        ]}
      >
        <BookComments bookId="book" onChanged={onChanged} />
      </MockedProvider>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole('button', { name: menu }));
  fireEvent.click(await screen.findByRole('menuitem', { name: /Удалить/ }));
  fireEvent.click(
    within(await screen.findByRole('dialog')).getByRole('button', { name: 'Удалить' }),
  );
  await waitFor(() => expect(onChanged).toHaveBeenCalledOnce());
  expect(api.remove).toHaveBeenCalledWith('r1');
});
