// @vitest-environment jsdom
vi.mock('components/common/Quotes', () => ({ default: () => null }));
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
import { translate } from 'app/language';

const mocks = vi.hoisted(() => ({ added: false, guest: false, dispatch: vi.fn() }));
vi.mock('store', () => ({
  bookSelectors: { filter: 'filter' },
  userSelectors: { curUser: 'user' },
  useAppSelector: (key: string) => (key === 'user' && mocks.guest ? undefined : {}),
  useAppDispatch: () => mocks.dispatch,
  updateBookFilter: (filter: unknown) => ({ type: 'filter', payload: filter }),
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
vi.mock('../../bookOpinion/bookOpinionView', () => ({
  default: () => <div>Посмотреть отзыв</div>,
}));
vi.mock('./bookComments', () => ({ default: () => null }));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;

  return {
    Card: ({ children }: any) => <section>{children}</section>,
    Space: Box,
    Rate: () => null,
    Tag: Box,
    Button: ({ children, onClick, ...props }: any) => (
      <button
        onClick={onClick}
        aria-label={props['aria-label']}
        aria-pressed={props['aria-pressed']}
      >
        {children}
      </button>
    ),
    Typography: {
      Title: ({ children, level }: any) => React.createElement(`h${level}`, null, children),
      Text: ({ id, children }: any) => <span id={id}>{children}</span>,
      Paragraph: Box,
    },
  };
});
import { instanceAxios } from 'api';
import BookInfo from './index';

afterEach(() => {
  cleanup();
  mocks.added = false;
  mocks.guest = false;
  vi.restoreAllMocks();
});

const setup = (tags: string[] | null = [], description = 'A book description') => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      match: null,
      groups: ['fiction'],
      traits: ['style', 'humor', 'characters'].map((key) => ({
        key,
        score: 4,
        reason: 'Описание',
      })),
      feedback: null,
      completed: false,
    },
  });
  const client = new ApolloClient({
    cache: new InMemoryCache(),
    link: new ApolloLink(
      (operation) =>
        new Observable((observer) => {
          if (operation.operationName === 'BookTags') {
            if (tags === null) observer.error(new Error('Unsupported field'));
            else
              observer.next({
                data: { bookTags: operation.variables.bookId === 'First' ? tags : [] },
              });
            observer.complete();

            return;
          }

          observer.next({
            data: {
              bookById: [
                {
                  __typename: 'Book',
                  id: operation.variables.bookId,
                  title: operation.variables.bookId,
                  description,
                  isDescriptionMachineTranslated: operation.variables.bookId === 'First',
                  isbn: '9780306406157',
                  isWanted: false,
                  isActiveBook: mocks.added,
                  coverUrl: null,
                  hasOpinion: mocks.added,
                  averageRating: mocks.added ? 5 : 0,
                  bookOpinionsCount: mocks.added ? 1 : 0,
                  bookAuthors: [
                    { author: { id: 'author-1', firstName: 'Jane', surname: 'Austen' } },
                    { author: { id: 'author-2', firstName: 'Charlotte', surname: 'Brontë' } },
                  ],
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

it('links all public topics and formats for guests and drops them when the book changes', async () => {
  mocks.guest = true;
  const tags = [
    'Наука & техника',
    'История',
    'Роман',
    'Космос',
    'Время',
    'Память',
    'Море',
    'Примеры диалогов',
    'Для работы',
    'Разбор кейсов',
    'Чек-листы',
  ];
  setup(['Прикладная', 'Для начинающих', ...tags, 'Лишняя']);
  const section = await screen.findByRole('region', { name: 'Метки' });
  expect(screen.queryByText(/ИИ/)).toBeNull();
  expect(screen.queryByText(/Прикладная|Для начинающих|Лишняя/)).toBeNull();
  const links = section.querySelectorAll('a');
  expect(
    [...links].map(({ pathname, search }) => [pathname, new URLSearchParams(search).get('tag')]),
  ).toEqual(tags.map((tag) => ['/books', tag]));
  expect(instanceAxios.get).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Next book'));
  await screen.findByText('Second');
  expect(screen.queryByText('Наука & техника')).toBeNull();
});

it('still shows the book if the public tags query fails', async () => {
  setup(null);
  expect(await screen.findByText('A book description')).toBeTruthy();
  expect(screen.queryByText(/Метки/)).toBeNull();
});

it.each([true, false])(
  'offers private shelves only to signed-in readers (guest %s)',
  async (guest) => {
    mocks.guest = guest;
    setup();
    await screen.findByText('First');
    if (guest) {
      expect(instanceAxios.get).not.toHaveBeenCalled();
      expect(screen.queryByText('ДНК книги')).toBeNull();
    } else {
      expect(await screen.findByText('ДНК книги')).toBeTruthy();
      expect(instanceAxios.get).toHaveBeenCalledWith('/api/dna/books/First?adaptive=true');
    }

    expect(!!screen.queryByRole('button', { name: translate('Choose shelves') })).toBe(!guest);
  },
);

it('renders shelf and reading actions together without duplicate keys', async ({
  onTestFinished,
}) => {
  const errors = vi.spyOn(console, 'error');
  onTestFinished(() => errors.mockRestore());
  setup();
  await screen.findByRole('button', { name: translate('Choose shelves') });
  expect(screen.getByRole('button', { name: 'Add to my books' })).toBeTruthy();
  expect(errors.mock.calls.some(([message]) => String(message).includes('same key'))).toBe(false);
});

it('shows the book advertising block', async () => {
  setup();
  await screen.findByText('First');
  expect(document.getElementById('yandex_rtb_R-A-20647493-3')).toBeTruthy();
});

it('refreshes review flags and ratings after a successful write', async () => {
  setup();
  expect(await screen.findByText('0 оценок читателей')).toBeTruthy();
  expect(screen.queryByText('Пока нет оценок')).toBeNull();
  fireEvent.click((await screen.findAllByText('Save review'))[1]);
  expect(await screen.findAllByText('Посмотреть отзыв')).toHaveLength(2);
  expect(screen.getByText('1 оценка читателей')).toBeTruthy();
  expect(screen.getByText('5.0 / 5')).toBeTruthy();
});
it('loads a new book when only its query parameter changes', async () => {
  setup();
  await screen.findByText('First');
  const heading = screen.getByRole('heading', { name: 'Описание' });
  expect(heading.nextElementSibling).toBe(screen.getByText('Машинный перевод'));
  fireEvent.click(screen.getByText('Next book'));
  expect(await screen.findByText('Second')).toBeTruthy();
  expect(screen.queryByText('First')).toBeNull();
  expect(screen.queryByText('Машинный перевод')).toBeNull();
});

it('shows the full-width title before the cover and includes the description in the book card', async () => {
  setup();
  const title = await screen.findByRole('heading', { name: 'First' });
  const cover = screen.getByRole('img', { name: 'First' });
  expect(title.compareDocumentPosition(cover) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(title.closest('section')).toBe(screen.getByText('A book description').closest('section'));
  expect(screen.getByText('ISBN: 9780306406157')).toBeTruthy();
});

it('toggles the bookmark only after a successful save', async () => {
  const save = vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
  setup();
  const button = await screen.findByRole('button', { name: 'Добавить в «Буду читать»' });
  fireEvent.click(button);
  expect(
    (await screen.findByRole('button', { name: 'Убрать из «Буду читать»' })).getAttribute(
      'aria-pressed',
    ),
  ).toBe('true');
  expect(save).toHaveBeenCalledWith('/user/wanted-books/First', true, {
    headers: { 'Content-Type': 'application/json' },
  });
  save.mockRejectedValueOnce(new Error('offline'));
  fireEvent.click(screen.getByRole('button', { name: 'Убрать из «Буду читать»' }));
  await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(2));
  expect(
    screen.getByRole('button', { name: 'Убрать из «Буду читать»' }).getAttribute('aria-pressed'),
  ).toBe('true');
  save.mockRestore();
});

it('opens the catalogue with the chosen author', async () => {
  setup();
  const author = await screen.findByRole('link', { name: 'Charlotte Brontë' });
  expect(author.getAttribute('href')).toBe('/books');
  fireEvent.click(author);
  expect(mocks.dispatch).toHaveBeenCalledWith({
    type: 'filter',
    payload: {
      averageRatingFrom: 0,
      averageRatingTo: 5,
      categories: [],
      author: { value: 'author-2', label: 'Charlotte Brontë' },
    },
  });
});

it('shows imported book links as text links without interpreting HTML or unsafe URLs', async () => {
  vi.spyOn(URL, 'canParse').mockImplementation(() => {
    throw new Error('URL.canParse is unavailable in Chrome 109');
  });
  setup(
    [],
    'Текст\n---\n- [Сборник](https://openlibrary.org/works/OL1W)\n[Другой](javascript:alert)\n[Ошибка](https://%)\n<img src=x>',
  );
  const link = await screen.findByRole('link', { name: 'Сборник' });
  expect(link.getAttribute('href')).toBe('https://openlibrary.org/works/OL1W');
  expect(screen.queryByRole('link', { name: 'Другой' })).toBeNull();
  expect(link.parentElement?.textContent).toContain('[Ошибка](https://%)');
  expect(link.parentElement?.textContent).not.toContain('---');
  expect(screen.getByText(/<img src=x>/)).toBeTruthy();
});
