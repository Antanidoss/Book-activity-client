// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import AllUsers from './index';

const mocks = vi.hoisted(() => ({
  viewer: undefined as string | undefined,
  picks: vi.fn(),
  reload: vi.fn().mockResolvedValue({}),
  login: vi.fn(),
  get: vi.fn(),
  subscribe: vi.fn(),
  unsubscribe: vi.fn(),
}));
vi.mock('@apollo/client', () => ({ useLazyQuery: () => [mocks.get], useQuery: mocks.picks }));
vi.mock('query', () => ({ GET_USERS: {}, GET_READER_PICKS: 'picks' }));
vi.mock('store', () => ({ userSelectors: { userId: 'id' }, useAppSelector: () => mocks.viewer }));
vi.mock('app/useLoginRedirect', () => ({ useLoginRedirect: () => mocks.login }));
vi.mock('api', () => ({
  userApi: { subscribeToUser: mocks.subscribe, unsubscribeUser: mocks.unsubscribe },
  isBadStatusCode: (status: number) => status > 204,
}));
vi.mock('common', () => ({ ROUT_PAGE_NAME: { USER_PROFILE: '/profile', BOOK_INFO: '/book' } }));
vi.mock('commonComponents', () => ({
  CustomSpin: () => <div>Loading</div>,
  SubUnsubButton: ({ userId, isSubscription, subscribeToUser, unsubscribeUser }: any) => (
    <button onClick={() => (isSubscription ? unsubscribeUser(userId) : subscribeToUser(userId))}>
      {isSubscription ? 'Отписаться' : 'Подписаться'} {userId}
    </button>
  ),
}));
vi.mock('react-router-dom', () => ({
  Link: ({ children, to }: any) => <a href={to}>{children}</a>,
}));
vi.mock('@ant-design/icons', () => ({
  BookOutlined: () => null,
  ReloadOutlined: () => null,
  UserOutlined: () => <span>Default avatar</span>,
}));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;

  return {
    Avatar: ({ src, icon, alt }: any) => (src ? <img src={src} alt={alt} /> : icon),
    Empty: ({ description }: any) => <div>{description}</div>,
    Modal: ({ children, title }: any) => (
      <div role="dialog">
        {title}
        {children}
      </div>
    ),
    Progress: ({ percent }: any) => <div>{percent}%</div>,
    Tabs: ({ items, activeKey, onChange }: any) => (
      <>
        {items.map(({ key, label }: any) => (
          <button
            role="tab"
            key={key}
            aria-selected={key === activeKey}
            onClick={() => onChange(key)}
          >
            {label}
          </button>
        ))}
        {items.find((item: any) => item.key === activeKey).children}
      </>
    ),
    Select: ({ value, options, onChange }: any) => (
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(({ label, value }: any) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    ),
    Button: ({ children, onClick, ...props }: any) => (
      <button aria-label={props['aria-label']} onClick={onClick}>
        {children}
      </button>
    ),
    Input: {
      Search: ({ onSearch, ...props }: any) => (
        <input
          aria-label={props['aria-label']}
          value={props.value}
          onChange={props.onChange}
          onKeyDown={(e: any) => {
            if (e.key === 'Enter') onSearch(e.currentTarget.value);
          }}
        />
      ),
    },
    Pagination: ({ current, total, pageSize, onChange }: any) => (
      <button disabled={current * pageSize >= total} onClick={() => onChange(current + 1)}>
        Next page
      </button>
    ),
    Typography: { Paragraph: Box, Title: Box },
  };
});
it('uses one reader search field and returns to the first page', async () => {
  mocks.get.mockResolvedValue({
    data: { users: { totalCount: 21, items: [{ id: '1', userName: 'Reader' }] } },
  });
  render(<AllUsers />);
  await screen.findByText('Reader');
  fireEvent.click(screen.getByText('Next page'));
  await screen.findByText('Reader');
  const name = screen.getByRole('textbox');
  expect(name.getAttribute('aria-label')).toBe(
    'Поиск читателей по имени, псевдониму или прочитанной книге',
  );
  fireEvent.change(name, { target: { value: '@Ann' } });
  fireEvent.keyDown(name, { key: 'Enter' });
  await vi.waitFor(() =>
    expect(mocks.get).toHaveBeenLastCalledWith(
      expect.objectContaining({
        variables: { skip: 0, take: 20, sort: 'POPULAR', search: '@Ann' },
      }),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  localStorage.clear();
  mocks.viewer = undefined;
  vi.clearAllMocks();
});
it('offers retry when the user list fails to load', async () => {
  mocks.get
    .mockResolvedValueOnce({ error: new Error('offline') })
    .mockResolvedValueOnce({ data: { users: { items: [] } } });
  render(<AllUsers />);
  await screen.findByText('Не удалось загрузить читателей.');
  fireEvent.click(screen.getByText('Повторить'));
  expect(await screen.findByText('Читатели не найдены')).toBeTruthy();
});
it('loads readers beyond the first page', async () => {
  mocks.get.mockImplementation((options) =>
    Promise.resolve({
      data: {
        users: {
          totalCount: 21,
          items: [
            {
              id: 'reader',
              userName: options?.variables?.skip === 20 ? 'Later reader' : 'First reader',
              activeBookCount: 0,
              bookOpinionCount: 0,
            },
          ],
        },
      },
    }),
  );
  render(<AllUsers />);
  await screen.findByText('First reader');
  fireEvent.click(screen.getByText('Next page'));
  expect(await screen.findByText('Later reader')).toBeTruthy();
});

it.each([20, 0])('returns to an existing page when results shrink to %s', async (remaining) => {
  let shrunk = false;
  mocks.get.mockImplementation(({ variables }) => {
    if (variables.skip === 20) shrunk = true;

    return Promise.resolve({
      data: {
        users: {
          totalCount: shrunk ? remaining : 21,
          items:
            variables.skip === 0 && (!shrunk || remaining) ? [{ id: '1', userName: 'Reader' }] : [],
        },
      },
    });
  });
  render(<AllUsers />);
  await screen.findByText('Reader');
  fireEvent.click(screen.getByText('Next page'));
  await vi.waitFor(() =>
    expect(mocks.get).toHaveBeenLastCalledWith(
      expect.objectContaining({ variables: expect.objectContaining({ skip: 0 }) }),
    ),
  );
  if (remaining) expect(await screen.findByText('Reader')).toBeTruthy();
  expect(mocks.get).toHaveBeenCalledTimes(3);
});

it('ignores a stale page response after changing the search', async () => {
  let finishOld!: (value: unknown) => void;
  mocks.get.mockImplementation(({ variables }) =>
    variables.skip === 20
      ? new Promise((resolve) => {
          finishOld = resolve;
        })
      : Promise.resolve({
          data: {
            users: {
              totalCount: 21,
              items: [{ id: '1', userName: variables.search || 'Initial' }],
            },
          },
        }),
  );
  render(<AllUsers />);
  await screen.findByText('Initial');
  fireEvent.click(screen.getByText('Next page'));
  await vi.waitFor(() => expect(finishOld).toBeTypeOf('function'));
  const name = screen.getByLabelText('Поиск читателей по имени, псевдониму или прочитанной книге');
  fireEvent.change(name, { target: { value: 'Ann' } });
  fireEvent.keyDown(name, { key: 'Enter' });
  await screen.findByText('Ann');
  finishOld({ data: { users: { totalCount: 0, items: [] } } });
  await vi.waitFor(() => expect(screen.getByText('Ann')).toBeTruthy());
  expect(mocks.get).toHaveBeenCalledTimes(3);
});

it('shows reader images and a fallback for missing avatars', async () => {
  mocks.get.mockResolvedValue({
    data: {
      users: {
        totalCount: 2,
        items: [
          { id: '1', userName: 'First', avatarDataBase64: 'AQID' },
          { id: '2', userName: 'Second', avatarDataBase64: null },
        ],
      },
    },
  });
  render(<AllUsers />);
  expect(((await screen.findByRole('img', { name: 'First' })) as HTMLImageElement).src).toBe(
    'data:image/png;base64,AQID',
  );
  expect(screen.getByText('Default avatar')).toBeTruthy();
});

it('shows the number of completed books', async () => {
  mocks.get.mockResolvedValue({
    data: {
      users: {
        totalCount: 1,
        items: [
          {
            id: '1',
            userName: 'Reader',
            completedBookCount: 2,
            activeBookCount: 3,
            bookOpinionCount: 0,
          },
        ],
      },
    },
  });
  render(<AllUsers />);
  expect(await screen.findByText('Прочитано: 2 книги')).toBeTruthy();
  expect(screen.queryByText('3 active books')).toBeNull();
});

it('shows and updates the current reader’s subscriptions independently of followers', async () => {
  mocks.get.mockResolvedValue({
    data: {
      users: {
        totalCount: 2,
        items: [
          { id: '1', userName: 'Подписки', isSubscribed: true, isSubscription: false },
          { id: '2', userName: 'Follower', isSubscribed: false, isSubscription: true },
        ],
      },
    },
  });
  mocks.unsubscribe.mockResolvedValue({ status: 200 });
  mocks.subscribe.mockResolvedValue({ status: 200 });
  render(<AllUsers />);
  fireEvent.click(await screen.findByText('Отписаться 1'));
  await screen.findByText('Подписаться 1');
  fireEvent.click(screen.getByText('Подписаться 2'));
  await screen.findByText('Отписаться 2');
  expect(mocks.unsubscribe).toHaveBeenCalledWith('1');
  expect(mocks.subscribe).toHaveBeenCalledWith('2');
});

function reader(id: string) {
  return { id, userName: 'reader' + id, isSubscribed: false, avatarDataBase64: null };
}

function pick(readerId: string, title = 'Дюна') {
  return {
    readerId,
    match: 91,
    sharedCategory: 'Фантастика',
    similarRatings: 2,
    commonCount: 3,
    mutualCount: 4,
    books: [{ book: { id: title, title }, grade: null, myGrade: 0 }],
    progress: 51,
    myProgress: 0,
  };
}

function signIn(similar = [pick('1')]) {
  mocks.viewer = 'viewer';
  mocks.picks.mockReturnValue({
    data: {
      readerPicksPage: {
        readers: similar.map((item) => reader(item.readerId)),
        sections: [{ kind: 'SIMILAR', items: similar }],
      },
    },
    refetch: mocks.reload,
  });
}

it('loads only the public list for guests and sends each sort to the server', async () => {
  mocks.get.mockResolvedValue({ data: { users: { items: [], totalCount: 0 } } });
  render(<AllUsers />);
  for (const sort of ['TRENDING', 'COMPLETED', 'REVIEWS', 'NEWEST', 'POPULAR']) {
    fireEvent.change(screen.getByRole('combobox'), { target: { value: sort } });
    await vi.waitFor(() =>
      expect(mocks.get).toHaveBeenLastCalledWith(
        expect.objectContaining({ variables: expect.objectContaining({ sort, skip: 0 }) }),
      ),
    );
  }

  fireEvent.click(screen.getByRole('tab', { name: 'Для вас' }));
  expect(mocks.login).toHaveBeenCalled();
  expect(mocks.picks).not.toHaveBeenCalled();
});

it('searches across all readers and restores the previous tab on clear', async () => {
  signIn();
  mocks.get.mockResolvedValue({
    data: { users: { items: [{ id: '2', userName: 'Found' }], totalCount: 1 } },
  });
  render(<AllUsers />);
  expect(mocks.picks).toHaveBeenCalledWith(
    'picks',
    expect.objectContaining({ fetchPolicy: 'network-only' }),
  );
  expect(mocks.get).not.toHaveBeenCalled();
  const input = screen.getByRole('textbox');
  fireEvent.change(input, { target: { value: ' Дюна ' } });
  await screen.findByText('Found');
  expect(mocks.get).toHaveBeenCalledWith(
    expect.objectContaining({
      variables: {
        sort: 'POPULAR',
        skip: 0,
        take: 20,
        filter: { id: { neq: 'viewer' } },
        search: 'Дюна',
      },
    }),
  );
  fireEvent.change(input, { target: { value: '' } });
  expect(screen.getByText('Похожие на вас')).toBeTruthy();
  fireEvent.click(screen.getByRole('tab', { name: 'Все читатели' }));
  fireEvent.change(input, { target: { value: 'Ann' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  fireEvent.change(input, { target: { value: '' } });
  expect(await screen.findByText('Found')).toBeTruthy();
});

it('compares public grades including zero, links profiles and removes a successful follow everywhere', async () => {
  signIn();
  mocks.picks.mockReturnValue({
    data: {
      readerPicksPage: {
        readers: [
          { ...reader('2'), userName: 'subscribed', isSubscribed: true },
          { ...reader('1'), avatarDataBase64: 'AQID' },
        ],
        sections: [
          { kind: 'SIMILAR', items: [pick('1'), pick('2')] },
          { kind: 'CIRCLE', items: [pick('1')] },
        ],
      },
    },
  });
  mocks.get.mockResolvedValue({ data: { users: { totalCount: 0, items: [] } } });
  mocks.subscribe.mockResolvedValueOnce({ status: 500 }).mockResolvedValueOnce({ status: 200 });
  render(<AllUsers />);
  expect(screen.queryByText('subscribed')).toBeNull();
  expect(screen.getAllByAltText('reader1').map((img) => img.getAttribute('src'))).toEqual([
    'data:image/png;base64,AQID',
    'data:image/png;base64,AQID',
  ]);
  expect(screen.getAllByText('reader1')[0].closest('a')?.href).toContain('/profile?userId=1');
  fireEvent.click(screen.getAllByText('Сравнить')[0]);
  const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('91%')).toBeTruthy();
  expect(dialog.getByText(/Фантастика/)).toBeTruthy();
  expect(dialog.getByText('0 ★')).toBeTruthy();
  expect(dialog.getByText('—')).toBeTruthy();
  fireEvent.click(dialog.getByText('Подписаться 1'));
  await vi.waitFor(() => expect(mocks.subscribe).toHaveBeenCalledTimes(1));
  fireEvent.click(dialog.getByText('Подписаться 1'));
  await vi.waitFor(() => expect(screen.queryByText('reader1')).toBeNull());
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByText('Популярные читатели')).toBeTruthy();
});

it('groups co-readers by book and separates discovery books from shared grades', () => {
  signIn();
  mocks.picks.mockReturnValue({
    data: {
      readerPicksPage: {
        readers: [reader('1'), reader('2'), reader('3')],
        sections: [
          { kind: 'SIMILAR', items: [] },
          { kind: 'TOGETHER', items: [pick('1'), pick('2', 'Солярис')] },
          {
            kind: 'DISCOVER',
            items: [
              {
                ...pick('3'),
                match: null,
                books: [{ book: { id: 'Новая', title: 'Новая' }, grade: 4.5 }],
              },
            ],
          },
        ],
      },
    },
  });
  render(<AllUsers />);
  expect(screen.queryByText('Похожие на вас')).toBeNull();
  expect(screen.getByText('Вы прочитали 0%')).toBeTruthy();
  expect(screen.getByText('51%')).toBeTruthy();
  expect(screen.queryByText('reader2')).toBeNull();
  fireEvent.click(screen.getByText('Солярис'));
  expect(screen.getByText('reader2')).toBeTruthy();
  expect(screen.queryByText('reader1')).toBeNull();
  expect(screen.getByText('reader3')).toBeTruthy();
  expect(screen.getByText('4,5 ★')).toBeTruthy();
  expect(screen.getByText('Новая').closest('a')?.getAttribute('href')).toBe('/book?bookId=Новая');
  expect(screen.queryByText('Сравнить')).toBeNull();
  expect(screen.queryByText('91%')).toBeNull();
});

it('previews three readers and expands the daily dozen', () => {
  signIn(Array.from({ length: 15 }, (_, i) => pick(String(i))));
  render(<AllUsers />);
  expect(screen.getAllByRole('article')).toHaveLength(3);
  fireEvent.click(screen.getByText('Показать ещё'));
  expect(screen.getAllByRole('article')).toHaveLength(12);
  expect(screen.queryByText('reader12')).toBeNull();
  fireEvent.click(screen.getByText('Показать ещё'));
  expect(screen.getByText('reader14')).toBeTruthy();
});

it('shows previously hidden readers without a dismiss action', () => {
  signIn();
  localStorage.setItem('readerPicks:viewer', JSON.stringify({ dismissed: ['1'] }));
  render(<AllUsers />);
  expect(screen.getByText('reader1')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Неинтересно/ })).toBeNull();
});

it('retries errors without displaying server diagnostics', () => {
  signIn();
  mocks.picks.mockReturnValue({ error: new Error('internal'), refetch: mocks.reload });
  render(<AllUsers />);
  expect(screen.queryByText('internal')).toBeNull();
  fireEvent.click(screen.getByText('Повторить'));
  expect(mocks.reload).toHaveBeenCalled();
});

it('keeps daily order through reload, rotates manually and downranks only displayed readers next day', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-20T12:00:00Z'));
  signIn(Array.from({ length: 36 }, (_, i) => pick(String(i))));
  const first = () =>
    within(screen.getAllByRole('article')[0]).getByText(/^reader\d+$/).textContent;
  const start = render(<AllUsers />);
  expect(first()).toBe('reader0');
  start.unmount();
  const sameDay = render(<AllUsers />);
  expect(first()).toBe('reader0');
  fireEvent.click(screen.getByText('Обновить подборку'));
  expect(mocks.reload).toHaveBeenCalled();
  expect(first()).toBe('reader12');
  sameDay.unmount();
  const refreshed = render(<AllUsers />);
  expect(first()).toBe('reader12');
  refreshed.unmount();
  vi.setSystemTime(new Date('2026-12-21T12:00:00Z'));
  const tomorrow = render(<AllUsers />);
  expect(first()).toBe('reader3');
  tomorrow.unmount();
  render(<AllUsers />);
  expect(first()).toBe('reader3');
});

it('falls back to popular readers without suggesting self or subscriptions', async () => {
  signIn([]);
  localStorage.setItem('readerPicks:viewer', JSON.stringify({ dismissed: ['3'] }));
  mocks.get.mockResolvedValue({
    data: {
      users: {
        totalCount: 3,
        items: [
          { id: 'viewer', userName: 'Self' },
          { id: '2', userName: 'Followed', isSubscribed: true },
          { id: '3', userName: 'Popular' },
        ],
      },
    },
  });
  render(<AllUsers />);
  await screen.findByText('Popular');
  expect(screen.queryByText('Self')).toBeNull();
  expect(screen.queryByText('Followed')).toBeNull();
  expect(mocks.get).toHaveBeenCalledWith(
    expect.objectContaining({
      variables: expect.objectContaining({
        sort: 'POPULAR',
        onlyUnfollowed: true,
        filter: { id: { neq: 'viewer' } },
      }),
    }),
  );
  expect(screen.queryByRole('button', { name: /Неинтересно/ })).toBeNull();
});

it('uses a fresh subscription after a new directory search', async () => {
  mocks.get.mockResolvedValue({
    data: {
      users: {
        totalCount: 1,
        items: [{ id: '2', userName: 'Other', isSubscribed: false, subscribersCount: 3 }],
      },
    },
  });
  mocks.subscribe.mockResolvedValue({ status: 200 });
  render(<AllUsers />);
  fireEvent.click(await screen.findByText('Подписаться 2'));
  await screen.findByText('Отписаться 2');
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Other' } });
  await screen.findByText('Подписаться 2');
  expect(screen.getByText('3 подписчика')).toBeTruthy();
});
