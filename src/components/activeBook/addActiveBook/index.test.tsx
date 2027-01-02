// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { translate } from 'app/language';
import { ConfigProvider } from 'antd';

const mocks = vi.hoisted(() => ({
  create: vi.fn(),
  publicEdition: vi.fn(),
  completed: vi.fn(),
  paper: vi.fn(),
  authenticated: true,
}));
const shelves = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('api', async () => ({
  instanceAxios: shelves,
  apiErrorMessage: (await import('api/instanceAxios')).apiErrorMessage,
}));
vi.mock('store', () => ({
  userSelectors: { isAuthenticated: () => true },
  useAppSelector: () => mocks.authenticated,
}));
vi.mock('components/reader/api', () => ({ readerApi: mocks }));
import AddActiveBook from './index';

afterEach(cleanup);
beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: () => ({
      matches: false,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  });
  vi.clearAllMocks();
  mocks.authenticated = true;
  shelves.get.mockResolvedValue({ data: [] });
  mocks.create.mockResolvedValue({ activeBookId: 'active-id' });
  mocks.completed.mockResolvedValue({ activeBookId: 'active-id' });
});

function open() {
  const done = vi.fn();
  render(
    <MemoryRouter>
      <ConfigProvider theme={{ token: { motion: false } }}>
        <AddActiveBook bookId="book-id" onAddActiveBookSuccess={done} />
      </ConfigProvider>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Добавить в мои книги'));

  return done;
}

test('opens the catalog edition without asking for a file and supports retry', async () => {
  mocks.publicEdition
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce({ activeBookId: 'a1' });
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<AddActiveBook bookId="book-id" available />} />
        <Route path="/reader/a1" element={<p>Читалка</p>} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('Читать сейчас'));
  expect(screen.getByRole('radio', { name: 'Читать на сайте' })).toHaveProperty('checked', true);
  expect(screen.queryByText('Выбрать файл')).toBeNull();
  const submit = screen.getAllByRole('button', { name: 'Читать сейчас' }).at(-1)!;
  fireEvent.click(submit);
  await screen.findByText(translate('Could not add the book. Try again.'));
  fireEvent.click(submit);
  await screen.findByText('Читалка');
  expect(mocks.publicEdition).toHaveBeenCalledWith('book-id', []);
  expect(mocks.create).not.toHaveBeenCalled();
});

function toggleShelves() {
  fireEvent.click(screen.getByRole('button', { name: /Выбрать полки/ }));
}

test('unmounts the cancelled form and reopens it with the original defaults', async () => {
  const done = open();
  fireEvent.click(screen.getByRole('radio', { name: 'Читаю самостоятельно' }));
  fireEvent.click(screen.getByRole('button', { name: 'Отмена' }));
  await waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
  expect(done).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Добавить в мои книги'));
  expect(screen.getAllByRole('radio')).toHaveLength(3);
  expect(screen.getByRole('radio', { name: 'Загрузить файл' })).toHaveProperty('checked', true);
});

test('sends a guest to login with a resumable action for the selected book', () => {
  mocks.authenticated = false;

  function Login() {
    const { state } = useLocation();

    return <output>{state.returnTo}</output>;
  }

  const { unmount } = render(
    <MemoryRouter initialEntries={['/books']}>
      <Routes>
        <Route path="/books" element={<AddActiveBook bookId="book-id" compactTitle="Solaris" />} />
        <Route path="/login" element={<Login />} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Войдите, чтобы добавить · Solaris' }));
  const url = new URL(screen.getByRole('status').textContent!, 'https://example.test');
  expect(url.pathname + url.search).toBe('/book?bookId=book-id');
  unmount();
  mocks.authenticated = true;
  render(
    <MemoryRouter initialEntries={[url.pathname + url.search + url.hash]}>
      <AddActiveBook bookId="book-id" />
    </MemoryRouter>,
  );
  expect(screen.getByRole('radio', { name: 'Читаю самостоятельно' })).toHaveProperty(
    'checked',
    true,
  );
});

test('keeps existing shelves and adds selections including an inline creation across format changes', async () => {
  shelves.get.mockResolvedValueOnce({
    data: [
      { id: 'old', name: 'Summer', containsBook: true, isPublic: false },
      { id: 'new', name: 'Winter', containsBook: false, isPublic: true },
    ],
  });
  shelves.post.mockResolvedValueOnce({ data: { id: 'created' } });
  const updated = vi.fn();
  window.addEventListener('shelves-updated', updated, { once: true });
  open();
  expect(shelves.get).not.toHaveBeenCalled();
  toggleShelves();
  const existing = await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Summer' });
  expect(shelves.get).toHaveBeenCalledWith('/shelves?bookId=book-id');
  expect(existing.checked).toBe(true);
  expect(existing.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Winter ' + translate('Public shelf') }));
  expect(screen.queryByLabelText('Название полки')).toBeNull();
  expect(screen.queryByRole('switch')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Новая полка' }));
  const name = screen.getByLabelText('Название полки');
  expect(document.activeElement).toBe(name);
  const create = screen.getByRole<HTMLButtonElement>('button', { name: 'Создать полку' });
  fireEvent.change(name, { target: { value: '   ' } });
  expect(create.disabled).toBe(true);
  fireEvent.change(name, { target: { value: '  Spring ' } });
  const visibility = screen.getByRole('switch', { name: translate('Show shelf on my profile') });
  expect(visibility.getAttribute('aria-checked')).toBe('false');
  fireEvent.click(visibility);
  fireEvent.click(create);
  const created = await screen.findByRole<HTMLInputElement>('checkbox', {
    name: 'Spring ' + translate('Public shelf'),
  });
  expect(created.checked).toBe(true);
  expect(screen.queryByLabelText('Название полки')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Новая полка' }));
  expect(
    screen
      .getByRole('switch', { name: translate('Show shelf on my profile') })
      .getAttribute('aria-checked'),
  ).toBe('false');
  toggleShelves();
  expect(
    screen.getByRole('button', { name: 'Выбрать полки (2)' }).getAttribute('aria-expanded'),
  ).toBe('false');
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(shelves.post).toHaveBeenCalledWith('/shelves', { name: 'Spring', isPublic: true });
  expect(updated).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('radio', { name: 'Прочитана' }));
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  await screen.findByText('Книга добавлена как прочитанная.');
  expect(mocks.completed).toHaveBeenCalledWith('book-id', ['new', 'created']);
});

test('requires a new selection when a shelf became public in another tab', async () => {
  const shelf = { id: 'a', name: 'Summer', containsBook: false, isPublic: false };
  shelves.get
    .mockResolvedValueOnce({ data: [shelf] })
    .mockResolvedValueOnce({ data: [{ ...shelf, isPublic: true }] });
  open();
  toggleShelves();
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Summer' }));
  toggleShelves();
  fireEvent(window, new Event('focus'));
  await screen.findByText(translate('Some shelves changed. Check your selection.'));
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: /Summer/ }).checked).toBe(false);
  fireEvent.click(screen.getByRole('radio', { name: 'Прочитана' }));
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  await screen.findByText('Книга добавлена как прочитанная.');
  expect(mocks.completed).toHaveBeenCalledWith('book-id', []);
});

test('allows adding a book when loading shelves fails', async () => {
  shelves.get.mockRejectedValueOnce(new Error('offline'));
  open();
  toggleShelves();
  await screen.findByText('Не удалось загрузить полки.');
  fireEvent.click(screen.getByRole('radio', { name: 'Прочитана' }));
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  await screen.findByText('Книга добавлена как прочитанная.');
  expect(mocks.completed).toHaveBeenCalledWith('book-id', []);
});

test('keeps the shelf name when creation reaches the server limit', async () => {
  shelves.post.mockRejectedValueOnce({ response: { data: { errorCode: 4206 } } });
  open();
  toggleShelves();
  const name = await screen.findByLabelText<HTMLInputElement>('Название полки');
  fireEvent.change(name, { target: { value: 'Autumn' } });
  fireEvent.click(screen.getByRole('button', { name: 'Создать полку' }));
  await screen.findByText('Можно создать не больше 10 личных полок.');
  expect(shelves.post).toHaveBeenCalledWith('/shelves', { name: 'Autumn', isPublic: false });
  expect(name.value).toBe('Autumn');
  expect(mocks.create).not.toHaveBeenCalled();
});

test.each(['book.pdf', 'book.epub', 'book.FB2'])(
  'adds %s without page fields or automatic navigation',
  async (name) => {
    const done = open();
    const file = new File(['file'], name);
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(input.accept.split(',')).toContain(name.slice(name.lastIndexOf('.')).toLowerCase());
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByText(name)).toBeTruthy();
    expect(screen.queryByLabelText('Pages read')).toBeNull();
    expect(screen.queryByLabelText('Total pages')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
    expect(await screen.findByText('Файл успешно загружен.')).toBeTruthy();
    expect(mocks.create).toHaveBeenCalledWith('book-id', file, []);
    const reader = screen.getByRole('link', { name: 'Открыть книгу' });
    expect(reader.getAttribute('href')).toBe('/reader/active-id');
    expect(reader.getAttribute('target')).toBeNull();
    expect(done).not.toHaveBeenCalled();
  },
);

test('keeps the displayed book file consistent with the file being uploaded', async () => {
  mocks.create.mockReturnValueOnce(new Promise(() => {}));
  open();
  const file = new File(['first'], 'first.pdf');
  fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
  await screen.findByText(file.name);
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  await waitFor(() => expect(mocks.create).toHaveBeenCalledWith('book-id', file, []));
  const picker = screen.getByRole('button', { name: 'Выбрать файл' }) as HTMLButtonElement;
  const input = document.querySelector<HTMLInputElement>('input[type=file]')!;
  if (!picker.disabled && !input.disabled) {
    fireEvent.change(input, { target: { files: [new File(['second'], 'second.epub')] } });
    await act(async () => {});
  }

  expect(screen.queryByText('second.epub')).toBeNull();
  expect(screen.getByText(file.name)).toBeTruthy();
});

test('keeps the selected shelf when retrying a failed upload', async () => {
  shelves.get.mockResolvedValueOnce({
    data: [{ id: 'new', name: 'Winter', containsBook: false }],
  });
  mocks.create
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ activeBookId: 'active-id' });
  open();
  toggleShelves();
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Winter' }));
  const file = new File(['pdf'], 'book.pdf');
  fireEvent.change(document.querySelector('input[type="file"]')!, { target: { files: [file] } });
  expect(await screen.findByText('book.pdf')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  expect(await screen.findByText('Не удалось загрузить файл. Попробуйте ещё раз.')).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Повторить загрузку/ })).toHaveProperty(
      'disabled',
      false,
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: /Повторить загрузку/ }));
  expect(await screen.findByText('Файл успешно загружен.')).toBeTruthy();
  expect(mocks.create).toHaveBeenCalledTimes(2);
  expect(mocks.create).toHaveBeenLastCalledWith('book-id', file, ['new']);
});

test('requires a supported file before adding the book', async () => {
  open();
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  expect(
    await screen.findByText('Выберите файл PDF, EPUB или FB2 размером до 50 МБ.'),
  ).toBeTruthy();
  expect(mocks.create).not.toHaveBeenCalled();
});

test('shows the file upload flow in Russian', async () => {
  localStorage.setItem('language', 'ru');
  const { LanguageProvider } = await import('app/language');
  render(
    <LanguageProvider>
      <MemoryRouter>
        <AddActiveBook bookId="book-id" />
      </MemoryRouter>
    </LanguageProvider>,
  );
  fireEvent.click(screen.getByText('Добавить в мои книги'));
  expect(screen.getByRole('radio', { name: 'Загрузить файл' })).toHaveProperty('checked', true);
  expect(screen.getByRole('button', { name: 'Выбрать полки' }).getAttribute('aria-expanded')).toBe(
    'false',
  );
  expect(screen.getByText('PDF, EPUB, FB2 до 50 МБ')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Выбрать файл' })).toBeTruthy();
  localStorage.removeItem('language');
  document.documentElement.lang = 'ru';
});

test('adds an already read book without a file', async () => {
  const done = open();
  fireEvent.click(screen.getByRole('radio', { name: 'Прочитана' }));
  expect(document.querySelector('input[type="file"]')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  expect(await screen.findByText('Книга добавлена как прочитанная.')).toBeTruthy();
  expect(mocks.completed).toHaveBeenCalledWith('book-id', []);
  expect(mocks.create).not.toHaveBeenCalled();
  expect(done).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Закрыть'));
  await waitFor(() => expect(done).toHaveBeenCalledOnce());
});

test('retries adding a read book after an error', async () => {
  mocks.completed
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ activeBookId: 'active-id' });
  open();
  fireEvent.click(screen.getByRole('radio', { name: 'Прочитана' }));
  fireEvent.click(screen.getByRole('button', { name: 'Добавить книгу' }));
  expect(await screen.findByText('Не удалось добавить книгу. Попробуйте ещё раз.')).toBeTruthy();
  await waitFor(() =>
    expect(screen.getByRole('button', { name: /Добавить книгу/ })).toHaveProperty(
      'disabled',
      false,
    ),
  );
  fireEvent.click(screen.getByRole('button', { name: /Добавить книгу/ }));
  expect(await screen.findByText('Книга добавлена как прочитанная.')).toBeTruthy();
});

test('validates paper pages and adds a print book without uploading a file', async () => {
  shelves.get.mockResolvedValueOnce({
    data: Array.from({ length: 10 }, (_, i) => ({
      id: String(i),
      name: `Shelf ${i}`,
      containsBook: false,
    })),
  });
  mocks.paper.mockResolvedValue({ activeBookId: 'paper-id' });
  open();
  fireEvent.click(screen.getByRole('radio', { name: 'Читаю самостоятельно' }));
  toggleShelves();
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Shelf 9' }));
  expect(screen.queryByRole('button', { name: 'Создать полку' })).toBeNull();
  expect(document.querySelector('input[type="file"]')).toBeNull();
  const submit = screen.getByRole('button', { name: 'Добавить книгу' });
  const total = screen.getByRole('spinbutton', { name: 'Всего страниц' });
  const page = screen.getByRole('spinbutton', { name: 'Текущая страница' });
  expect(page).toHaveProperty('value', '0');
  fireEvent.click(submit);
  expect(mocks.paper).not.toHaveBeenCalled();
  fireEvent.change(total, { target: { value: '100' } });
  fireEvent.change(page, { target: { value: '101' } });
  fireEvent.click(submit);
  expect(mocks.paper).not.toHaveBeenCalled();
  fireEvent.change(page, { target: { value: '12' } });
  fireEvent.click(submit);
  expect(await screen.findByText('Книга добавлена')).toBeTruthy();
  expect(mocks.paper).toHaveBeenCalledWith('book-id', 100, 12, ['9']);
  expect(mocks.create).not.toHaveBeenCalled();
  expect(screen.queryByRole('link', { name: 'Открыть книгу' })).toBeNull();
});
