vi.mock('components/common/ImageCropModal', () => ({
  default: ({ file, free, onConfirm, onCancel }: any) =>
    file ? (
      <div>
        <span>{file.name}</span>
        <button
          onClick={() =>
            onConfirm(
              free ? new File(['crop'], 'cropped-' + file.name, { type: 'image/png' }) : file,
            )
          }
        >
          Apply crop
        </button>
        <button onClick={onCancel}>Cancel crop</button>
      </div>
    ) : null,
}));
// @vitest-environment jsdom
import { observeView } from './FeedSlot';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  post: vi.fn(),
  put: vi.fn(),
  get: vi.fn(),
  delete: vi.fn(),
  confirm: vi.fn(),
  user: { id: 'me' } as { id: string } | null,
}));
vi.mock('store', () => ({ userSelectors: { curUser: 'user' }, useAppSelector: () => mocks.user }));
vi.mock('api/instanceAxios', () => ({
  SERVER_ADDRESS: 'https://api.example',
  instanceAxios: { put: mocks.put, post: mocks.post, get: mocks.get, delete: mocks.delete },
}));
vi.mock('@apollo/client', () => ({ gql: () => ({}), useLazyQuery: () => [vi.fn(), {}] }));
vi.mock('antd', async () => {
  const Box = ({ children, style }: any) => <div style={style}>{children}</div>;

  return {
    Alert: (await import('antd/lib/alert')).default,
    Checkbox: (await import('antd/lib/checkbox')).default,
    Dropdown: (await import('antd/lib/dropdown')).default,
    Form: (await import('antd/lib/form')).default,
    Input: (await import('antd/lib/input')).default,
    Segmented: (await import('antd/lib/segmented')).default,
    Tag: (await import('antd/lib/tag')).default,
    Upload: (await import('antd/lib/upload')).default,
    Button: ({ children, onClick, ...props }: any) => (
      <button onClick={onClick} {...props}>
        {children}
      </button>
    ),
    Card: ({ title, children }: any) => (
      <section>
        {title}
        {children}
      </section>
    ),
    Avatar: ({ src, icon }: any) => (src ? <img src={src} alt="avatar" /> : <span>{icon}</span>),
    Modal: Object.assign(
      ({ open, title, children }: any) =>
        open ? (
          <div role="dialog" aria-label={title}>
            {children}
          </div>
        ) : null,
      { confirm: mocks.confirm },
    ),
    Select: ({ onChange }: any) => (
      <button
        onClick={() =>
          onChange([
            { value: 'b1', label: 'First book' },
            { value: 'b2', label: 'Second book' },
          ])
        }
      >
        Choose books
      </button>
    ),
    Space: Box,
    Typography: { Title: Box, Text: Box },
  };
});
import Feed, { FeedCard } from './index';

function showAllCards() {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        private callback: IntersectionObserverCallback,
        private options?: IntersectionObserverInit,
      ) {}
      observe(target: Element) {
        if (this.options?.rootMargin === '800px 0px')
          this.callback(
            [{ target, isIntersecting: true } as IntersectionObserverEntry],
            {} as IntersectionObserver,
          );
      }
      disconnect() {}
    },
  );
}

it('saves selected book mentions on the existing post and retains its illustration', async () => {
  const onEdited = vi.fn();
  mocks.get.mockResolvedValue({ data: { count: 0 } });
  mocks.put.mockResolvedValue({ status: 204 });
  const post = {
    id: 'p1',
    version: '42',
    title: 'A reading list',
    hasCover: true,
    content: '[{"text":"Books for today"},{"imageIndex":0}]',
    books: [{ id: 'b1', title: 'First book' }],
  };
  render(
    <MemoryRouter>
      <FeedCard
        item={{
          ...post,
          type: 'post',
          userId: 'me',
          userName: 'Jane',
          following: true,
          createdAt: '2026-01-01',
        }}
        currentUserId="me"
        fullPost
        onEdited={onEdited}
      />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Действия с постом' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: /Редактировать/ }));
  expect(screen.getByDisplayValue(post.title)).toBeTruthy();
  expect(screen.getByRole('textbox', { name: 'Текст поста' }).textContent).toContain(
    'Books for today',
  );
  expect(screen.getByRole('button', { name: 'Убрать иллюстрацию 1' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Choose books' }));
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  await waitFor(() => expect(onEdited).toHaveBeenCalledOnce());
  const [url, form] = mocks.put.mock.calls[0];
  expect(url).toBe('/api/feed/posts/p1');
  expect(form.getAll('bookIds')).toEqual(['b1', 'b2']);
  expect(form.getAll('images')).toEqual([]);
  expect(form.getAll('imageOrder')).toEqual(['0']);
  expect(form.get('removeCover')).toBe('false');
  expect(form.get('version')).toBe('42');
  expect(form.get('content')).toBe(post.content);
});

it.each([true, false])(
  'inserts separate ads after every three posts for guest=%s',
  async (guest) => {
    mocks.user = guest ? null : { id: 'me' };
    const items = Array.from({ length: 7 }, (_, i) => ({
      type: i === 1 ? 'quote' : 'post',
      id: `item-${i}`,
      userId: 'u',
      userName: 'Reader',
      content: '[{"text":"Text"}]',
      title: `Item ${i}`,
      createdAt: '2026-01-01T00:00:00Z',
      following: true,
    }));
    mocks.get.mockResolvedValue({ data: items });
    mocks.post.mockResolvedValue({ data: { items, before: '2026-01-01T00:00:00Z' } });
    showAllCards();
    render(
      <MemoryRouter>
        <Feed />
      </MemoryRouter>,
    );
    await screen.findByText('Item 6');
    const first = document.getElementById('yandex_rtb_R-A-20647493-4-item-3');
    const second = document.getElementById('yandex_rtb_R-A-20647493-4-item-6');
    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
    expect(
      screen.getByText('Item 3').compareDocumentPosition(first!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      first!.compareDocumentPosition(screen.getByText('Item 4')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  },
);

it('continues counting posts across guest feed pages without replacing earlier ads', async () => {
  mocks.user = null;
  const items = Array.from({ length: 21 }, (_, i) => ({
    type: 'post',
    id: `page-${i}`,
    userId: 'u',
    userName: 'Reader',
    content: '[{"text":"Text"}]',
    title: `Paged ${i}`,
    createdAt: '2026-01-01T00:00:00Z',
    following: true,
  }));
  mocks.get
    .mockResolvedValueOnce({ data: items.slice(0, 20) })
    .mockResolvedValueOnce({ data: items.slice(20) });
  showAllCards();
  render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  await screen.findByText('Paged 19');
  const first = document.getElementById('yandex_rtb_R-A-20647493-4-page-2');
  expect(first).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Показать ещё' }));
  await screen.findByText('Paged 20');
  expect(document.getElementById('yandex_rtb_R-A-20647493-4-page-20')).toBeTruthy();
  expect(document.getElementById('yandex_rtb_R-A-20647493-4-page-2')).toBe(first);
});

Object.defineProperty(window, 'matchMedia', {
  configurable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }),
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
  mocks.user = { id: 'me' };
  vi.clearAllMocks();
});

const memory = {
  userId: 'me',
  day: '2026-12-17',
  noteDate: '2025-12-17',
  isAnniversary: true,
  isQuote: false,
  text: 'Моя <b>личная</b> заметка',
  book: { id: 'b1', title: 'Вторая жизнь Уве', coverUrl: '/api/books/b1/cover?v=1' },
  authors: ['Фредрик Бакман'],
};

function showFeed() {
  mocks.post.mockImplementation(async (url) =>
    url === '/api/feed/list' ? { data: { items: [] } } : { status: 204 },
  );
  showAllCards();

  return render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
}

it('labels a published quote memory without claiming it is private', async () => {
  mocks.get.mockResolvedValueOnce({ data: { ...memory, isQuote: true, text: 'Цитата из книги' } });
  showFeed();
  expect(await screen.findByText('Цитата из книги')).toBeTruthy();
  expect(screen.getByText(/Ваша опубликованная цитата/)).toBeTruthy();
  expect(screen.getByText('Цитата из книги').closest('a')).toBeNull();
  expect(screen.queryByText('Открыть книгу')).toBeNull();
  expect(screen.queryByText('Видно только вам')).toBeNull();
  expect(screen.queryByText('Поделиться')).toBeNull();
});

it('keeps a private memory separate from the new post editor', async () => {
  mocks.get.mockResolvedValueOnce({ data: memory });
  showFeed();
  expect(await screen.findByText('В этот день год назад')).toBeTruthy();
  expect(mocks.get).toHaveBeenCalledWith('/api/feed/memory');
  const cover = screen.getByAltText(memory.book.title);
  const title = screen.getByText(memory.book.title);
  expect(cover.getAttribute('src')).toBe('https://api.example/api/books/b1/cover-300-1.webp');
  expect(cover.closest('a')?.getAttribute('href')).toBe('/book?bookId=b1');
  expect(title.closest('a')?.getAttribute('href')).toBe('/book?bookId=b1');
  expect(screen.getByText(memory.text)).toBeTruthy();
  expect(screen.getByText('Видно только вам')).toBeTruthy();
  expect(screen.queryByText('Поделиться')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Создать пост' }));
  expect(screen.getByRole('textbox', { name: 'Текст поста' }).textContent).toBe('');
  expect((screen.getByLabelText('Заголовок поста') as HTMLInputElement).value).toBe('');
});

it('hides a memory by user and day, with undo and no note text in storage', async () => {
  mocks.get.mockResolvedValueOnce({ data: memory }).mockResolvedValueOnce({ data: memory });
  const page = showFeed();
  fireEvent.click(await screen.findByLabelText('Скрыть до завтра'));
  expect(screen.queryByText(memory.text)).toBeNull();
  expect(JSON.stringify(localStorage)).not.toContain(memory.text);
  fireEvent.click(screen.getByText('Вернуть'));
  expect(screen.getByText(memory.text)).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Скрыть до завтра'));
  page.unmount();
  const next = showFeed();
  await screen.findByText('Вы всё посмотрели');
  expect(screen.queryByText(memory.text)).toBeNull();
  mocks.user = { id: 'other' };
  mocks.get.mockResolvedValueOnce({ data: { ...memory, userId: 'other', text: 'Другая заметка' } });
  next.rerender(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  expect(await screen.findByText('Другая заметка')).toBeTruthy();
  mocks.user = { id: 'me' };
  mocks.get.mockResolvedValueOnce({ data: { ...memory, userId: 'other', text: 'Другая заметка' } });
  next.rerender(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  await screen.findByText('Вы всё посмотрели');
  expect(screen.queryByText('Другая заметка')).toBeNull();
  expect(screen.queryByText(memory.text)).toBeNull();
  next.unmount();
  mocks.get.mockResolvedValueOnce({ data: { ...memory, day: '2026-12-18', isAnniversary: false } });
  showFeed();
  expect(await screen.findByText('Книжное воспоминание')).toBeTruthy();
});

it('refreshes a memory if the response arrives after midnight UTC', async () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date('2026-12-17T23:59:59Z'));
    mocks.get
      .mockImplementationOnce(async () => {
        vi.setSystemTime(new Date('2026-12-18T00:00:01Z'));

        return { data: memory };
      })
      .mockResolvedValueOnce({ data: { ...memory, day: '2026-12-18', text: 'Новый день' } });
    showFeed();
    await act(async () => vi.advanceTimersByTimeAsync(5));
    expect(screen.queryByText(memory.text)).toBeNull();
    expect(screen.getByText('Новый день')).toBeTruthy();
  } finally {
    vi.useRealTimers();
  }
});

it('keeps the feed available when a memory cannot load', async () => {
  mocks.get.mockRejectedValueOnce(new Error('Offline'));
  showFeed();
  expect(await screen.findByText('Вы всё посмотрели')).toBeTruthy();
  expect(screen.queryByText('Видно только вам')).toBeNull();
});

it('shows public activity to guests without saving views', async () => {
  mocks.user = null;
  mocks.get.mockResolvedValue({
    data: [
      {
        type: 'quote',
        id: 'q1',
        userId: 'u1',
        userName: 'Jane',
        content: 'A public quote',
        createdAt: '2026-01-01T00:00:00Z',
        following: false,
      },
    ],
  });
  showAllCards();
  render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  expect(await screen.findByText('A public quote')).toBeTruthy();
  expect(
    screen.getByRole('link', { name: 'Войдите, чтобы подписываться и публиковать посты' }),
  ).toBeTruthy();
  expect(mocks.get).toHaveBeenCalledWith('/api/feed/guest', { params: { avatarUrls: true } });
  expect(mocks.get.mock.calls.some(([url]) => url === '/api/feed/memory')).toBe(false);
  expect(mocks.post).not.toHaveBeenCalled();
});

it('loads the next guest page using the last public item as a cursor', async () => {
  mocks.user = null;
  const items = Array.from({ length: 20 }, (_, i) => ({
    type: 'post',
    id: `p${i}`,
    userId: 'u1',
    userName: 'Jane',
    content: '[{"text":"Post"}]',
    createdAt: '2026-01-01T00:00:00Z',
    following: false,
  }));
  mocks.get.mockResolvedValueOnce({ data: items }).mockResolvedValueOnce({ data: [] });
  showAllCards();
  render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  await waitFor(() => expect(screen.getAllByText('Post').length).toBeGreaterThanOrEqual(20));
  fireEvent.click(await screen.findByRole('button', { name: 'Показать ещё' }));
  await waitFor(() =>
    expect(mocks.get).toHaveBeenLastCalledWith('/api/feed/guest', {
      params: { avatarUrls: true, before: items[19].createdAt, afterId: 'p19', afterType: 'post' },
    }),
  );
  expect(await screen.findByText('Пока больше публикаций нет')).toBeTruthy();
});

it('renders suggested posts safely and offers the viewed history when caught up', async () => {
  mocks.post.mockResolvedValue({
    data: {
      items: [
        {
          type: 'post',
          id: 'p1',
          userId: 'u1',
          userName: 'Jane',
          content: '[{"text":"Hello","bold":true}]',
          createdAt: '2026-01-01T00:00:00Z',
          following: false,
        },
      ],
      before: '2026-01-02T00:00:00Z',
    },
  });
  showAllCards();
  render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  expect(await screen.findByText('Hello')).toBeTruthy();
  expect(screen.getByText(/Рекомендация/)).toBeTruthy();
  expect(screen.getByText('Вы всё посмотрели')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Посмотреть просмотренное' })).toBeTruthy();
  await waitFor(() =>
    expect(mocks.post).toHaveBeenCalledWith(
      '/api/feed/list',
      expect.objectContaining({
        seen: false,
        exclude: [],
        before: null,
        sessionId: expect.any(String),
      }),
      { params: { avatarUrls: true } },
    ),
  );
});

it('unmounts distant cards and restores them without losing an open discussion', async () => {
  const events: { emit: IntersectionObserverCallback; nodes: Element[] }[] = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      nodes: Element[] = [];
      constructor(emit: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        if (options?.rootMargin && options.rootMargin !== '300px')
          events.push({ emit, nodes: this.nodes });
      }
      observe(node: Element) {
        this.nodes.push(node);
      }
      disconnect() {}
    },
  );
  const items = Array.from({ length: 20 }, (_, i) => ({
    type: 'post',
    id: String(i),
    title: 'Post ' + i,
    userId: 'other',
    userName: 'Reader',
    content: 'Text',
    createdAt: '2026-01-01',
    following: true,
    likesCount: 0,
    hasLike: false,
  }));
  mocks.get.mockResolvedValue({ data: { items: [], totalCount: 0 } });
  mocks.post.mockResolvedValue({ data: { items } });
  render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  await screen.findByText('Post 0');
  expect(screen.queryByText('Post 19')).toBeNull();
  expect(events).toHaveLength(1);
  const { emit, nodes } = events[0];
  expect(nodes).toHaveLength(20);
  const change = (isIntersecting: boolean) =>
    act(() =>
      emit(
        nodes.map(
          (target) =>
            ({
              target,
              isIntersecting,
              boundingClientRect: { height: 200 },
            }) as IntersectionObserverEntry,
        ),
        {} as IntersectionObserver,
      ),
    );
  const firstCard = () => within(document.getElementById('feed-item-post-0')!);
  const comments = firstCard().getByRole('button', { name: 'Комментарии' });
  await act(async () => fireEvent.click(comments));
  change(false);
  expect(screen.queryByText('Post 1')).toBeNull();
  expect(screen.getByText('Post 0')).toBeTruthy();
  change(true);
  expect(screen.getByText('Post 1')).toBeTruthy();
  expect(firstCard().getByRole('button', { name: 'Комментарии' })).toBe(comments);
  await act(async () => fireEvent.click(comments));
  await act(async () => fireEvent.click(firstCard().getByRole('button', { name: 'Нравится' })));
  expect(firstCard().getByRole('button', { name: 'Убрать лайк' })).toBeTruthy();
  change(false);
  expect(screen.queryByText('Post 0')).toBeNull();
  change(true);
  expect(firstCard().getByRole('button', { name: 'Убрать лайк' })).toBeTruthy();
});

it('restarts the view timer when layout shifts move a tall card across half the viewport', () => {
  vi.useFakeTimers();
  let resize!: () => void;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal('innerHeight', 800);
  const target = document.createElement('div');
  let top = 500;
  vi.spyOn(target, 'getBoundingClientRect').mockImplementation(
    () => ({ top, bottom: top + 2000, height: 2000 }) as DOMRect,
  );
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe(target: Element) {
        this.callback(
          [{ target, isIntersecting: true } as IntersectionObserverEntry],
          {} as IntersectionObserver,
        );
      }
      disconnect() {}
    },
  );
  const mark = vi.fn();
  const stop = observeView(target, mark);
  try {
    top = 350;
    resize();
    vi.advanceTimersByTime(1500);
    top = 500;
    resize();
    top = 350;
    resize();
    vi.advanceTimersByTime(1999);
    expect(mark).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(mark).toHaveBeenCalledOnce();
  } finally {
    stop();
    vi.useRealTimers();
  }
});

it('marks a visible card only after two continuous seconds', () => {
  vi.useFakeTimers();
  let emit!: IntersectionObserverCallback;
  let target!: Element;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: IntersectionObserverCallback) {
        emit = callback;
      }
      observe(element: Element) {
        target = element;
      }
      disconnect() {}
    },
  );
  const bounds = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockReturnValue({ top: 0, bottom: 100, height: 100 } as DOMRect);
  const onSeen = vi.fn();
  const item = {
    type: 'quote',
    id: 'q',
    userId: 'u',
    userName: 'Jane',
    content: 'Text',
    createdAt: '2026-01-01',
    following: true,
  };
  render(
    <MemoryRouter>
      <FeedCard item={item} onSeen={onSeen} />
    </MemoryRouter>,
  );
  const change = (isIntersecting: boolean) =>
    emit(
      [
        {
          target,
          isIntersecting,
          boundingClientRect: target.getBoundingClientRect(),
        } as IntersectionObserverEntry,
      ],
      {} as IntersectionObserver,
    );
  change(true);
  act(() => vi.advanceTimersByTime(1500));
  change(false);
  change(true);
  act(() => vi.advanceTimersByTime(1999));
  expect(onSeen).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(onSeen).toHaveBeenCalledWith({ type: 'quote', id: 'q' });
  bounds.mockRestore();
  vi.useRealTimers();
});

it('locks the editor while the post is being saved', async () => {
  let resolveSave!: () => void;
  mocks.post.mockImplementation((url: string) =>
    url === '/api/feed/list'
      ? Promise.resolve({ data: { items: [], before: '2026-01-02T00:00:00Z' } })
      : new Promise<{ status: number }>((resolve) => {
          resolveSave = () => resolve({ status: 204 });
        }),
  );
  showAllCards();
  render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  expect(screen.queryByRole('textbox', { name: 'Текст поста' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Создать пост' }));
  expect(screen.getByRole('dialog', { name: 'Новый пост' })).toBeTruthy();
  const editor = screen.getByRole('textbox', { name: 'Текст поста' });
  editor.textContent = 'Draft';
  fireEvent.click(screen.getByRole('button', { name: 'Опубликовать' }));
  expect(await screen.findByText('Введите заголовок поста.')).toBeTruthy();
  expect(screen.queryByLabelText('Анонс для ленты')).toBeNull();
  expect(mocks.post.mock.calls.some(([url]) => url === '/api/feed/posts')).toBe(false);
  fireEvent.change(screen.getByLabelText('Заголовок поста'), { target: { value: 'Заголовок' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Добавить анонс для ленты' }));
  fireEvent.change(screen.getByLabelText('Анонс для ленты'), { target: { value: 'Предпросмотр' } });
  fireEvent.click(screen.getByRole('button', { name: 'Choose books' }));
  fireEvent.click(screen.getByRole('button', { name: 'Опубликовать' }));
  expect(editor.getAttribute('contenteditable')).toBe('false');
  const form = mocks.post.mock.calls.find(([url]) => url === '/api/feed/posts')![1];
  expect(form.getAll('bookIds')).toEqual(['b1', 'b2']);
  expect(form.get('title')).toBe('Заголовок');
  expect(form.get('preview')).toBe('Предпросмотр');
  await act(async () => resolveSave());
  expect(screen.queryByRole('dialog', { name: 'Новый пост' })).toBeNull();
});

it.each([4, 5, 6])('shows at most four of %i books in a post preview', (count) => {
  const item = {
    type: 'post',
    id: 'p1',
    userId: 'u1',
    userName: 'Jane',
    content: 'Text',
    createdAt: '2026-01-01',
    following: true,
    books: Array.from({ length: count }, (_, i) => ({ id: `b${i}`, title: `Book ${i}` })),
  };
  const view = render(
    <MemoryRouter>
      <FeedCard item={item} />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: 'Book 3' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Book 4' })).toBeNull();
  if (count > 4) {
    expect(
      screen
        .getByRole('link', { name: `+ ${count - 4} ${count === 5 ? 'книга' : 'книги'}` })
        .getAttribute('href'),
    ).toBe('/post/p1');
  } else {
    expect(screen.queryByText(/^\+ /)).toBeNull();
  }

  view.rerender(
    <MemoryRouter>
      <FeedCard item={item} fullPost />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: `Book ${count - 1}` })).toBeTruthy();
  expect(screen.queryByText(/^\+ /)).toBeNull();
});

it.each([
  [5, 'книга'],
  [6, 'книги'],
  [9, 'книг'],
  [25, 'книга'],
])('uses the correct Russian form for %i mentioned books', (count, word) => {
  const item = {
    type: 'post',
    id: 'p1',
    userId: 'u1',
    userName: 'Jane',
    content: 'Text',
    createdAt: '2026-01-01',
    following: true,
    books: Array.from({ length: count }, (_, i) => ({ id: `b${i}`, title: `Book ${i}` })),
  };
  render(
    <MemoryRouter>
      <FeedCard item={item} />
    </MemoryRouter>,
  );
  expect(screen.getByRole('link', { name: `+ ${count - 4} ${word}` })).toBeTruthy();
});

it('asks for confirmation before deleting a post', async () => {
  const item = {
    type: 'post',
    id: 'p1',
    userId: 'me',
    userName: 'Jane',
    content: 'Text',
    createdAt: '2026-01-01',
    following: true,
  };
  const onDeleted = vi.fn();
  mocks.delete.mockResolvedValue({});
  render(
    <MemoryRouter>
      <FeedCard item={item} currentUserId="me" onDeleted={onDeleted} />
    </MemoryRouter>,
  );
  expect(screen.queryByRole('menuitem', { name: /Удалить/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Действия с постом' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: /Удалить/ }));
  expect(mocks.confirm).toHaveBeenCalledOnce();
  expect(mocks.delete).not.toHaveBeenCalled();
  const confirmation = mocks.confirm.mock.calls[0][0];
  expect(confirmation.title).toBe('Удалить пост?');
  expect(confirmation.cancelText).toBe('Отмена');
  await act(async () => confirmation.onOk());
  expect(mocks.delete).toHaveBeenCalledWith('/api/feed/posts/p1');
  expect(onDeleted).toHaveBeenCalledOnce();
});

it('keeps a deleted post out of the feed when the next page finishes loading', async () => {
  showAllCards();
  const items = Array.from({ length: 20 }, (_, i) => ({
    type: 'post',
    id: 'post-' + i,
    userId: i === 0 ? 'me' : 'other',
    userName: 'Reader',
    title: 'Post ' + i,
    content: 'Text',
    createdAt: '2026-01-01T00:00:00Z',
  }));
  const response = (posts: typeof items) => ({
    data: { items: [...posts], before: '2026-01-01T00:00:00Z' },
  });
  let finishPage!: () => void;
  mocks.get.mockResolvedValue({ data: { count: 0, liked: false } });
  mocks.post
    .mockResolvedValueOnce(response(items))
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishPage = () => resolve(response([]));
        }),
    )
    .mockImplementation(async () => response(items));
  mocks.delete.mockImplementationOnce(async () => {
    items.shift();
  });
  render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  await screen.findByRole('link', { name: 'Post 0' });
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Показать ещё' })));
  expect(finishPage).toBeTypeOf('function');
  fireEvent.click(screen.getByRole('button', { name: 'Действия с постом' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: /Удалить/ }));
  await act(async () => mocks.confirm.mock.lastCall![0].onOk());
  expect(mocks.delete).toHaveBeenCalledWith('/api/feed/posts/post-0');
  await act(async () => finishPage());
  expect(screen.getByRole('link', { name: 'Post 1' })).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'Post 0' })).toBeNull();
});

it('shows author avatar and clickable book covers below a post and styles quotes', () => {
  const post = {
    type: 'post',
    id: 'p1',
    userId: 'u1',
    userName: 'Jane',
    avatarDataBase64: 'AQI=',
    content: '[{"text":"Text"}]',
    createdAt: '2026-01-01',
    following: true,
    books: [
      { id: 'b1', title: 'First', coverUrl: '/api/books/b1/cover?v=1' },
      { id: 'b2', title: 'Second', openLibraryCoverId: 345 },
    ],
  };
  const view = render(
    <MemoryRouter>
      <FeedCard item={post} />
    </MemoryRouter>,
  );
  expect(screen.getByAltText('avatar').getAttribute('src')).toContain('AQI=');
  for (const version of ['first', 'changed']) {
    const avatarUrl = '/api/feed/avatars/u1?v=' + version;
    view.rerender(
      <MemoryRouter>
        <FeedCard item={{ ...post, avatarUrl }} />
      </MemoryRouter>,
    );
    expect(screen.getByAltText('avatar').getAttribute('src')).toBe(
      'https://api.example' + avatarUrl,
    );
  }

  expect(screen.getByRole('link', { name: 'First' }).textContent).toContain('First');
  expect(screen.getByText('Text').closest<HTMLDivElement>('div[style]')?.style.fontSize).toBe(
    '18px',
  );
  expect(screen.getByRole('link', { name: 'First' }).getAttribute('href')).toBe('/book?bookId=b1');
  expect(screen.getByRole('link', { name: 'Second' }).getAttribute('href')).toBe('/book?bookId=b2');
  expect(screen.getByAltText('First').getAttribute('src')).toBe(
    'https://api.example/api/books/b1/cover-300-1.webp',
  );
  expect(screen.getByAltText('Second').getAttribute('src')).toContain('/b/id/345-M.jpg');
  expect(
    screen.getByText('Text').compareDocumentPosition(screen.getByAltText('First')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  view.rerender(
    <MemoryRouter>
      <FeedCard item={{ ...post, type: 'quote', content: 'Цитата' }} />
    </MemoryRouter>,
  );
  expect(screen.getByText('Цитата').style.fontFamily).toContain('Georgia');
});

it('does not allow switching the feed mode while its request is pending', async () => {
  let resolveHistory!: (value: unknown) => void;
  mocks.post.mockImplementation((url: string, body: { seen: boolean }) =>
    url === '/api/feed/list' && body.seen
      ? new Promise((resolve) => {
          resolveHistory = resolve;
        })
      : Promise.resolve({ data: { items: [], before: '2026-01-02T00:00:00Z' } }),
  );
  showAllCards();
  render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  const button = await screen.findByRole('button', { name: 'Посмотреть просмотренное' });
  fireEvent.click(button);
  expect((button as HTMLButtonElement).disabled).toBe(true);
  await waitFor(() => expect(resolveHistory).toBeTypeOf('function'));
  await act(async () => resolveHistory({ data: { items: [], before: '2026-01-02T00:00:00Z' } }));
  expect(screen.getByRole('button', { name: 'Новые публикации' })).toBeTruthy();
});

it('does not reload unseen items when more than 100 views are waiting to be sent', async () => {
  for (let i = 0; i < 101; i++) localStorage.setItem(`feed-pending:me:post:${i}`, '1');
  mocks.post.mockRejectedValue(new Error('offline'));
  showAllCards();
  render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  expect(await screen.findByText('Не удалось загрузить ленту.')).toBeTruthy();
  expect(mocks.post.mock.calls.some((call) => call[0] === '/api/feed/list')).toBe(false);
});

it('loads unseen items during view delivery and shares that delivery with history', async () => {
  showAllCards();
  localStorage.setItem('feed-pending:me:post:previous', '1');
  let finish!: () => void;
  const delivery = new Promise<void>((resolve) => {
    finish = resolve;
  });
  mocks.post.mockImplementation(async (url) => {
    if (url === '/api/feed/views') await delivery;

    return { data: { items: [] } };
  });
  render(<Feed />, { wrapper: MemoryRouter });
  const historyButton = await screen.findByRole('button', { name: 'Посмотреть просмотренное' });
  expect(mocks.post).toHaveBeenCalledWith(
    '/api/feed/list',
    expect.objectContaining({ seen: false, exclude: [{ type: 'post', id: 'previous' }] }),
    { params: { avatarUrls: true } },
  );
  fireEvent.click(historyButton);
  expect(mocks.post).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem('feed-pending:me:post:previous')).toBe('1');
  await act(async () => finish());
  expect(mocks.post).toHaveBeenCalledTimes(3);
  expect(mocks.post).toHaveBeenLastCalledWith(
    '/api/feed/list',
    expect.objectContaining({ seen: true, exclude: [] }),
    { params: { avatarUrls: true } },
  );
  expect(localStorage.getItem('feed-pending:me:post:previous')).toBeNull();
});
it('delivers views added during an earlier batch before asking for history', async () => {
  vi.useFakeTimers();
  localStorage.setItem('feed-pending:me:post:a', '1');
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    top: 0,
    bottom: 100,
    height: 100,
  } as DOMRect);
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(
        private callback: IntersectionObserverCallback,
        private options?: IntersectionObserverInit,
      ) {}
      observe(target: Element) {
        if (this.options?.threshold)
          this.callback(
            [{ target, isIntersecting: true } as IntersectionObserverEntry],
            {} as IntersectionObserver,
          );
      }
      disconnect() {}
    },
  );
  const post = {
    type: 'post',
    id: 'b',
    userId: 'other',
    userName: 'Reader',
    content: 'Body',
    createdAt: '2026-01-01',
    likesCount: 0,
    hasLike: false,
  };
  let finish!: () => void;
  mocks.post
    .mockImplementationOnce(
      () =>
        new Promise<void>((done) => {
          finish = done;
        }),
    )
    .mockResolvedValueOnce({ data: { items: [post] } })
    .mockResolvedValueOnce({ status: 204 })
    .mockResolvedValueOnce({ data: { items: [] } });
  await act(async () => {
    render(<Feed />, { wrapper: MemoryRouter });
  });
  act(() => vi.advanceTimersByTime(2000));
  expect(localStorage.getItem('feed-pending:me:post:b')).toBe('1');
  fireEvent.click(screen.getByRole('button', { name: 'Посмотреть просмотренное' }));
  await act(async () => finish());
  expect(mocks.post).toHaveBeenNthCalledWith(3, '/api/feed/views', [{ type: 'post', id: 'b' }]);
  expect(mocks.post).toHaveBeenNthCalledWith(
    4,
    '/api/feed/list',
    expect.objectContaining({ seen: true }),
    { params: { avatarUrls: true } },
  );
});

import { ProfilePosts } from './index';

it('restores a profile post that moved into the spare row', async () => {
  mocks.user = null;
  const old = history.state;
  const href = new URL('/post/4', location.href).href;
  history.replaceState({ profilePosts: { userId: 'u1', shown: 4, postId: '4', href } }, '');
  mocks.get.mockResolvedValueOnce({
    data: Array.from({ length: 5 }, (_, i) => ({
      id: String(i),
      type: 'post',
      userId: 'u1',
      userName: 'Reader',
      title: 'Post ' + i,
      content: 'Body',
      createdAt: '2026-01-01',
    })),
  });
  try {
    render(<ProfilePosts userId="u1" />, { wrapper: MemoryRouter });
    expect(await screen.findByText('Post 4')).toBeTruthy();
  } finally {
    history.replaceState(old, '');
  }
});

it('can retry posts on another reader’s profile after the initial load fails', async () => {
  mocks.get.mockRejectedValueOnce(new Error('Offline')).mockResolvedValue({
    data: [
      {
        type: 'post',
        id: 'p1',
        userId: 'u1',
        userName: 'Reader',
        title: 'Recovered post',
        content: 'Post text',
        createdAt: '2026-01-01T00:00:00Z',
      },
    ],
  });
  render(
    <MemoryRouter>
      <ProfilePosts userId="u1" />
    </MemoryRouter>,
  );
  await waitFor(() =>
    expect(mocks.get).toHaveBeenCalledWith('/api/feed/posts/u1', {
      params: { take: 5, avatarUrls: true },
    }),
  );
  fireEvent.click(await screen.findByRole('button', { name: /повторить|попробовать снова/i }));
  expect(await screen.findByRole('link', { name: 'Recovered post' })).toBeTruthy();
});

it('keeps all 20 legacy posts and retries from the last one after a failed next page', async () => {
  const posts = Array.from({ length: 30 }, (_, i) => ({
    type: 'post',
    id: 'p' + i,
    userId: 'u1',
    userName: 'Reader',
    title: 'Profile post ' + i,
    content: 'Post text',
    createdAt: new Date(Date.UTC(2026, 0, 30 - i)).toISOString(),
    following: false,
  }));
  mocks.user = null;
  mocks.get
    .mockResolvedValueOnce({ data: posts.slice(0, 20) })
    .mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce({ data: posts.slice(20) });
  render(
    <MemoryRouter>
      <ProfilePosts userId="u1" />
    </MemoryRouter>,
  );
  const more = await screen.findByRole('button', { name: 'Загрузить ещё' });
  for (let i = 0; i < 4; i++) fireEvent.click(more);
  const postLinks = () => screen.getAllByText(/^Profile post /, { selector: 'a[href]' });
  expect(postLinks()).toHaveLength(20);
  await act(async () => fireEvent.click(more));
  expect(mocks.get).toHaveBeenLastCalledWith('/api/feed/posts/u1', {
    params: { take: 5, avatarUrls: true, before: posts[19].createdAt, afterId: 'p19' },
  });
  expect(postLinks()).toHaveLength(20);
  await act(async () => fireEvent.click(more));
  expect(mocks.get.mock.calls[1]).toEqual(mocks.get.mock.calls[2]);
  expect(postLinks()).toHaveLength(24);
  fireEvent.click(more);
  fireEvent.click(more);
  expect(
    screen.getAllByRole('link', { name: /^Profile post / }).map((link) => link.textContent),
  ).toEqual(posts.map((post) => post.title));
  expect(screen.queryByRole('button', { name: 'Загрузить ещё' })).toBeNull();
});

it('shows an empty state for the selected posts filter in another reader’s profile', async () => {
  mocks.get.mockResolvedValue({ data: [] });
  render(
    <MemoryRouter>
      <ProfilePosts userId="u1" />
    </MemoryRouter>,
  );
  await waitFor(() => expect(mocks.get).toHaveBeenCalled());
  await act(async () => {});
  expect(screen.queryByText('Посты')).toBeNull();
  expect(screen.getByText('Постов пока нет.')).toBeTruthy();
});

it('shows one post link without a composer or pagination in the overview', async () => {
  mocks.get.mockResolvedValueOnce({
    data: [
      { id: 'p1', title: 'Новая запись' },
      { id: 'p2', title: 'Старая запись' },
    ],
  });
  render(<ProfilePosts userId="me" preview />, { wrapper: MemoryRouter });
  expect((await screen.findByRole('link', { name: /Новая запись/ })).getAttribute('href')).toBe(
    '/post/p1',
  );
  expect(screen.queryByText('Старая запись')).toBeNull();
  expect(screen.queryByText('Загрузить ещё')).toBeNull();
  expect(screen.queryByText('Создать пост')).toBeNull();
});

it('keeps post creation available in an empty own profile', async () => {
  mocks.get.mockResolvedValue({ data: [] });
  render(
    <MemoryRouter>
      <ProfilePosts userId="me" />
    </MemoryRouter>,
  );
  await waitFor(() => expect(mocks.get).toHaveBeenCalled());
  await act(async () => {});
  expect(screen.queryByText('Посты')).toBeNull();
  const createButton = screen.getByRole('button', { name: 'Создать пост' });
  expect(createButton).toBeTruthy();
  expect(createButton.parentElement?.style.maxWidth).toBe('');
  expect(createButton.parentElement?.style.margin).toBe('');
});

it('reveals a distant profile post when reached by keyboard', async () => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  mocks.user = null;
  mocks.get.mockResolvedValueOnce({
    data: Array.from({ length: 4 }, (_, i) => ({
      id: 'p' + i,
      type: 'post',
      title: 'Profile post ' + i,
      content: 'Body',
      userName: 'Reader',
      userId: 'u1',
      createdAt: '2026-01-01',
    })),
  });
  render(<ProfilePosts userId="u1" />, { wrapper: MemoryRouter });
  await screen.findByText('Посты');
  expect(screen.queryByText('Profile post 3')).toBeNull();
  fireEvent.focus(screen.getAllByLabelText('Показать публикацию').at(-1)!);
  expect(screen.getByText('Profile post 3')).toBeTruthy();
});

it('shows four profile posts and reveals more in batches', async () => {
  showAllCards();
  const items = Array.from({ length: 9 }, (_, i) => ({
    type: 'post',
    id: `p${i}`,
    userId: 'u1',
    userName: 'Jane',
    content: `Post text ${i}`,
    title: `Post title ${i}`,
    imageCount: 2,
    likesCount: 0,
    hasLike: false,
    createdAt: '2026-01-01',
    following: true,
  }));
  mocks.get
    .mockResolvedValueOnce({ data: items.slice(0, 5) })
    .mockResolvedValueOnce({ data: items.slice(5) })
    .mockResolvedValueOnce({ data: [] });
  render(
    <MemoryRouter>
      <ProfilePosts userId="u1" />
    </MemoryRouter>,
  );
  expect(await screen.findByText('Post text 3')).toBeTruthy();
  expect(screen.queryByRole('link', { name: 'All images' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Post title 0' }).getAttribute('href')).toBe('/post/p0');
  expect(screen.getByText('Посты').parentElement?.style.maxWidth).toBe('760px');
  expect(screen.queryByText('Post text 4')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Загрузить ещё' }));
  expect(await screen.findByText('Post text 7')).toBeTruthy();
  expect(mocks.get).toHaveBeenLastCalledWith('/api/feed/posts/u1', {
    params: { take: 4, avatarUrls: true, before: items[4].createdAt, afterId: 'p4' },
  });
  expect(screen.getByText('Post text 4')).toBeTruthy();
  expect(screen.queryByText('Post text 8')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Загрузить ещё' }));
  expect(await screen.findByText('Post text 8')).toBeTruthy();
  expect(mocks.get).toHaveBeenLastCalledWith('/api/feed/posts/u1', {
    params: { take: 4, avatarUrls: true, before: items[8].createdAt, afterId: 'p8' },
  });
  expect(screen.queryByRole('button', { name: 'Загрузить ещё' })).toBeNull();
});

it('keeps the expanded profile and its cursor when deleting a post consumes the spare row', async () => {
  showAllCards();
  const posts = Array.from({ length: 10 }, (_, i) => ({
    id: `p${i}`,
    type: 'post',
    userId: 'me',
    userName: 'Jane',
    title: `Title ${i}`,
    content: `Body ${i}`,
    likesCount: 0,
    hasLike: false,
    createdAt: '2026-01-01',
    following: true,
  }));
  mocks.get
    .mockResolvedValueOnce({ data: posts.slice(0, 5) })
    .mockResolvedValueOnce({ data: posts.slice(5, 9) })
    .mockResolvedValueOnce({ data: [posts[6], posts[8], posts[9]] });
  mocks.delete.mockResolvedValueOnce({});
  render(
    <MemoryRouter>
      <ProfilePosts userId="me" />
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'Загрузить ещё' }));
  expect(await screen.findByText('Body 7')).toBeTruthy();
  fireEvent.click(screen.getAllByRole('button', { name: 'Действия с постом' })[6]);
  fireEvent.click(await screen.findByRole('menuitem', { name: /Удалить/ }));
  await act(async () => mocks.confirm.mock.calls[0][0].onOk());
  expect(mocks.delete).toHaveBeenCalledWith('/api/feed/posts/p6');
  expect(screen.queryByText('Body 6')).toBeNull();
  expect(screen.queryByText('Body 7')).toBeTruthy();
  expect(screen.getByText('Body 8')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Загрузить ещё' }));
  expect(await screen.findByText('Body 9')).toBeTruthy();
  expect(mocks.get).toHaveBeenLastCalledWith('/api/feed/posts/me', {
    params: { take: 5, avatarUrls: true, before: posts[8].createdAt, afterId: 'p8' },
  });
  expect(screen.getByText('Body 8')).toBeTruthy();
  expect(screen.queryByText('Body 6')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Загрузить ещё' })).toBeNull();
});

it('publishes and displays a heading with formatted text', async () => {
  mocks.post.mockImplementation((url: string) =>
    Promise.resolve(url === '/api/feed/list' ? { data: { items: [], before: null } } : {}),
  );
  showAllCards();
  render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Создать пост' }));
  fireEvent.change(screen.getByLabelText('Заголовок поста'), { target: { value: 'Заголовок' } });
  const command = vi.fn();
  document.execCommand = command;
  fireEvent.click(screen.getByRole('button', { name: 'Заголовок' }));
  expect(command).toHaveBeenCalledWith('formatBlock', false, 'h3');
  const editor = screen.getByRole('textbox', { name: 'Текст поста' });
  editor.innerHTML =
    '<h3>A <b>title</b></h3><div>Body</div><blockquote><div>First line</div><div><b>Second line</b></div></blockquote>';
  fireEvent.click(screen.getByRole('button', { name: 'Опубликовать' }));
  await waitFor(() =>
    expect(mocks.post).toHaveBeenCalledWith(
      '/api/feed/posts',
      expect.anything(),
      expect.anything(),
    ),
  );
  const form = mocks.post.mock.calls.find(([url]) => url === '/api/feed/posts')![1];
  expect(form.has('preview')).toBe(false);
  const content = form.get('content');
  expect(JSON.parse(content)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ text: 'A ', heading: true }),
      expect.objectContaining({ text: 'title', heading: true, bold: true }),
      expect.objectContaining({ text: 'Body' }),
      expect.objectContaining({ text: '\n', quote: true }),
      expect.objectContaining({ text: 'Second line', quote: true, bold: true }),
    ]),
  );
  cleanup();
  render(
    <MemoryRouter>
      <FeedCard
        item={{
          type: 'post',
          id: 'p',
          userId: 'u',
          userName: 'Jane',
          content,
          createdAt: '2026-01-01',
          following: true,
        }}
      />
    </MemoryRouter>,
  );
  const quotes = document.querySelectorAll('blockquote');
  expect(quotes).toHaveLength(1);
  expect(quotes[0].textContent).toBe('First line\nSecond line');
  expect(screen.getByRole('heading', { name: 'A title' })).toBeTruthy();
  expect(screen.getByText('Body')).toBeTruthy();
});

it('shows the selected cover and excerpt in the feed and all images on the post page', () => {
  const item = {
    type: 'post',
    id: 'p',
    userId: 'u',
    userName: 'Jane',
    createdAt: '2026-01-01',
    following: true,
    title: 'Заголовок',
    preview: 'Introduction',
    content: '[{"text":"Full text"},{"imageIndex":0},{"text":"Middle paragraph"},{"imageIndex":1}]',
    imageCount: 2,
    hasCover: true,
  };
  const card = (fullPost: boolean) => (
    <MemoryRouter>
      <FeedCard item={item} fullPost={fullPost} />
    </MemoryRouter>
  );
  const { container, rerender } = render(card(false));
  expect(screen.getByText('Full text')).toBeTruthy();
  expect(screen.queryByText('Introduction')).toBeNull();
  expect(screen.queryByRole('link', { name: 'Читать далее' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'All images' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Заголовок' }).getAttribute('href')).toBe('/post/p');
  expect(container.querySelector('article img')?.getAttribute('src')).toBe(
    'https://api.example/api/feed/posts/p/cover',
  );
  rerender(card(true));
  expect(screen.getByText('Full text')).toBeTruthy();
  const images = container.querySelectorAll('article img');
  expect(Array.from(images, (image) => image.getAttribute('src'))).toEqual([
    'https://api.example/api/feed/posts/p/images/0',
    'https://api.example/api/feed/posts/p/images/1',
  ]);
  expect(images[0].nextElementSibling?.textContent).toBe('Middle paragraph');
  expect(screen.queryByRole('link', { name: 'Читать далее' })).toBeNull();
});

it.each(['quote', 'review'])('shows the book card below a %s', (type) => {
  const item = {
    type,
    id: 'item',
    userId: 'u1',
    userName: 'Jane',
    content: 'Content',
    createdAt: '2026-01-01',
    following: true,
    bookId: 'b1',
    bookTitle: 'Book',
    books: [{ id: 'b1', title: 'Book', coverUrl: '/api/books/b1/cover?v=1' }],
  };
  render(
    <MemoryRouter>
      <FeedCard item={item} />
    </MemoryRouter>,
  );
  const link = screen.getByRole('link', { name: 'Book' });
  expect(link.getAttribute('href')).toBe('/book?bookId=b1');
  expect(screen.getByAltText('Book').getAttribute('src')).toBe(
    'https://api.example/api/books/b1/cover-300-1.webp',
  );
  expect(
    screen.getByText('Content').compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});
it('publishes the confirmed cover crop', async () => {
  mocks.post.mockImplementation((url: string) =>
    Promise.resolve(url === '/api/feed/list' ? { data: { items: [] } } : { status: 204 }),
  );
  showAllCards();
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:cover'), revokeObjectURL: vi.fn() }),
  );
  const { container } = render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Создать пост' }));
  fireEvent.change(screen.getByLabelText('Заголовок поста'), { target: { value: 'Заголовок' } });
  screen.getByRole('textbox', { name: 'Текст поста' }).textContent = 'Text';
  const file = new File(['original'], 'original.jpg', { type: 'image/jpeg' });
  fireEvent.change(container.querySelectorAll('input[type=file]')[1], {
    target: { files: [file] },
  });
  fireEvent.click(await screen.findByText('Apply crop'));
  fireEvent.click(screen.getByRole('button', { name: 'Опубликовать' }));
  await waitFor(() =>
    expect(
      mocks.post.mock.calls.find(([url]) => url === '/api/feed/posts')?.[1].get('cover'),
    ).toEqual(expect.objectContaining({ name: 'original.jpg' })),
  );
});

it('crops selected illustrations in order and skips a cancelled image', async () => {
  mocks.post.mockImplementation((url: string) =>
    Promise.resolve(url === '/api/feed/list' ? { data: { items: [] } } : { status: 204 }),
  );
  showAllCards();
  render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Создать пост' }));
  fireEvent.change(screen.getByLabelText('Заголовок поста'), { target: { value: 'Заголовок' } });
  const editor = screen.getByRole('textbox', { name: 'Текст поста' });
  editor.textContent = 'Text';
  document.execCommand = vi.fn((command, _ui, value) => {
    if (command === 'insertHTML') editor.insertAdjacentHTML('beforeend', String(value));

    return true;
  });
  const files = [
    new File(['a'], 'first.png', { type: 'image/png' }),
    new File(['b'], 'second.png', { type: 'image/png' }),
  ];
  const input = document.querySelectorAll('input[type=file]')[0];
  fireEvent.change(input, { target: { files } });
  expect(await screen.findByText('first.png')).toBeTruthy();
  fireEvent.click(screen.getByText('Apply crop'));
  expect(await screen.findByText('second.png')).toBeTruthy();
  fireEvent.click(screen.getByText('Cancel crop'));
  await waitFor(() => expect(editor.querySelectorAll('[data-post-image]')).toHaveLength(1));
  fireEvent.click(screen.getByText('Опубликовать'));
  await waitFor(() =>
    expect(
      mocks.post.mock.calls.find(([url]) => url === '/api/feed/posts')?.[1].getAll('images'),
    ).toEqual([expect.objectContaining({ name: 'cropped-first.png' })]),
  );
});

it('keeps the order of multiple cropped illustrations in the published post', async () => {
  mocks.post.mockImplementation((url: string) =>
    Promise.resolve(url === '/api/feed/list' ? { data: { items: [] } } : { status: 204 }),
  );
  showAllCards();
  render(
    <MemoryRouter>
      <Feed />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Создать пост' }));
  fireEvent.change(screen.getByLabelText('Заголовок поста'), { target: { value: 'Заголовок' } });
  const editor = screen.getByRole('textbox', { name: 'Текст поста' });
  editor.textContent = 'Text';
  document.execCommand = vi.fn((command, _ui, value) => {
    if (command === 'insertHTML') editor.insertAdjacentHTML('beforeend', String(value));

    return true;
  });
  fireEvent.change(document.querySelectorAll('input[type=file]')[0], {
    target: {
      files: [
        new File(['a'], 'one.png', { type: 'image/png' }),
        new File(['b'], 'two.png', { type: 'image/png' }),
      ],
    },
  });
  expect(await screen.findByText('one.png')).toBeTruthy();
  fireEvent.click(screen.getByText('Apply crop'));
  expect(await screen.findByText('two.png')).toBeTruthy();
  fireEvent.click(screen.getByText('Apply crop'));
  await waitFor(() => expect(editor.querySelectorAll('[data-post-image]')).toHaveLength(2));
  fireEvent.click(screen.getByText('Опубликовать'));
  await waitFor(() =>
    expect(
      mocks.post.mock.calls.find(([url]) => url === '/api/feed/posts')?.[1].getAll('images'),
    ).toEqual([
      expect.objectContaining({ name: 'cropped-one.png' }),
      expect.objectContaining({ name: 'cropped-two.png' }),
    ]),
  );
});
