// @vitest-environment jsdom
import React from 'react';
import { configureStore } from '@reduxjs/toolkit';
import { Provider } from 'react-redux';
import users from 'store/users/slice';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import BookComments from './index';
import Login from 'components/account/login';
import AddBookOpinion from 'components/bookOpinion/addBookOpinion';
import { SubUnsubButton } from 'components/common/SubUnsubButton';

const mocks = vi.hoisted(() => ({ get: vi.fn(), auth: vi.fn() }));
vi.mock('@apollo/client', () => ({ useLazyQuery: () => [mocks.get] }));
vi.mock('query', () => ({ GET_BOOK_OPINIONS: {} }));
vi.mock('commonComponents', () => ({ CustomSpin: () => null }));
vi.mock('api', () => ({ userApi: { auth: mocks.auth } }));
vi.mock('components/account/ExternalLoginButtons', () => ({ default: () => null }));

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  mocks.get.mockResolvedValue({
    data: {
      bookOpinions: {
        totalCount: 1,
        items: [
          {
            user: { id: 'reader', userName: 'Reader' },
            description: 'Book review',
            grade: 4.5,
            hasLike: false,
            likesCount: 0,
            hasDislike: false,
            dislikesCount: 0,
          },
        ],
      },
    },
  });
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

it('displays four and a half stars for a review rated 4.5', async () => {
  render(
    <Provider store={configureStore({ reducer: { users } })}>
      <MemoryRouter>
        <BookComments bookId="b1" />
      </MemoryRouter>
    </Provider>,
  );
  const stars = (await screen.findAllByRole('radio')).map((star) => star.closest('li'));
  expect(stars.filter((star) => star?.classList.contains('ant-rate-star-full'))).toHaveLength(4);
  expect(stars.filter((star) => star?.classList.contains('ant-rate-star-half'))).toHaveLength(1);
});

function CurrentPage() {
  const location = useLocation();

  return <output>{location.pathname + location.search}</output>;
}

it.each([
  {
    action: 'liking a review',
    origin: '/book?bookId=b1',
    element: <BookComments bookId="b1" />,
    button: /^like 0$/i,
  },
  {
    action: 'adding a review',
    origin: '/book?bookId=b1',
    element: <AddBookOpinion bookId="b1" trigger={<button>Добавить отзыв</button>} />,
    button: /^Добавить отзыв$/,
  },
  {
    action: 'following a reader',
    origin: '/profile?userId=reader',
    element: (
      <SubUnsubButton
        userId="reader"
        isSubscription={false}
        subscribeToUser={vi.fn()}
        unsubscribeUser={vi.fn()}
      />
    ),
    button: /^Подписаться$/,
  },
])(
  'returns a guest to the original page after signing in from $action',
  async ({ origin, element, button }) => {
    mocks.auth.mockResolvedValue({
      success: true,
      result: { userId: 'me', userName: 'Me', roles: [] },
    });
    render(
      <Provider store={configureStore({ reducer: { users } })}>
        <MemoryRouter initialEntries={[origin]}>
          <CurrentPage />
          <Routes>
            <Route path={origin.split('?')[0]} element={element} />
            <Route path="/login" element={<Login />} />
            <Route path="/books" element={<div>Catalog</div>} />
          </Routes>
        </MemoryRouter>
      </Provider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: button }));
    expect(screen.getByRole('status').textContent).toBe('/login');
    const email = screen.getByRole('textbox');
    const form = email.closest('form')!;
    fireEvent.change(email, { target: { value: 'reader@example.com' } });
    fireEvent.change(form.querySelector('input[type="password"]')!, {
      target: { value: 'example-password' },
    });
    await act(async () => {
      fireEvent.submit(form);
    });
    expect(mocks.auth).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status').textContent).toBe(origin);
  },
);
