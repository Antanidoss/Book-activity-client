// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import {
  ApolloClient,
  ApolloProvider,
  InMemoryCache,
  ApolloLink,
  Observable,
} from '@apollo/client';
import { MemoryRouter, Link } from 'react-router-dom';
const mocks = vi.hoisted(() => ({ added: false }));
vi.mock('store', () => ({
  bookSelectors: { filter: 'filter' },
  useAppSelector: () => ({}),
  useAppDispatch: () => vi.fn(),
}));
vi.mock('commonComponents', () => ({ CustomSpin: () => <div>Loading</div> }));
vi.mock('../../activeBook/addActiveBook', () => ({
  default: ({ onAddActiveBookSuccess }: any) => (
    <button
      onClick={() => {
        mocks.added = true;
        onAddActiveBookSuccess();
      }}
    >
      Add to my books
    </button>
  ),
}));
vi.mock('../../bookOpinion/addBookOpinion', () => ({
  default: ({ onAddBookOpinion }: any) => (
    <button
      onClick={() => {
        mocks.added = true;
        onAddBookOpinion?.(5, 'Review');
      }}
    >
      Save review
    </button>
  ),
}));
vi.mock('../../bookOpinion/bookOpinionView', () => ({ default: () => <div>View review</div> }));
vi.mock('./bookComments', () => ({ default: () => null }));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  return {
    Card: Box,
    Space: Box,
    Rate: () => null,
    Tag: Box,
    Button: Box,
    Typography: { Title: Box, Text: Box, Paragraph: Box },
  };
});
import BookInfo from './index';
afterEach(() => {
  cleanup();
  mocks.added = false;
});

const setup = () => {
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink(
      (operation) =>
        new Observable((observer) => {
          observer.next({
            data: {
              bookById: [
                {
                  __typename: 'Book',
                  id: operation.variables.bookId,
                  title: operation.variables.bookId,
                  description: '',
                  isActiveBook: mocks.added,
                  imageDataBase64: '',
                  hasOpinion: mocks.added,
                  averageRating: mocks.added ? 5 : 0,
                  bookOpinionsCount: mocks.added ? 1 : 0,
                  bookAuthors: [],
                  bookCategories: [],
                },
              ],
            },
          });
          observer.complete();
        }),
    ),
  });
  render(
    <ApolloProvider client={client}>
      <MemoryRouter initialEntries={['/book?bookId=First']}>
        <Link to="/book?bookId=Second">Next book</Link>
        <BookInfo />
      </MemoryRouter>
    </ApolloProvider>,
  );
};
it('refreshes review flags and ratings after a successful write', async () => {
  setup();
  fireEvent.click(await screen.findByText('Save review'));
  expect(await screen.findByText('View review')).toBeTruthy();
  expect(screen.getByText('1 community ratings')).toBeTruthy();
});
it('loads a new book when only its query parameter changes', async () => {
  setup();
  await screen.findByText('First');
  fireEvent.click(screen.getByText('Next book'));
  expect(await screen.findByText('Second')).toBeTruthy();
  expect(screen.queryByText('First')).toBeNull();
});
