// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  saveReview: vi.fn(),
  completeReading: vi.fn(),
  updatePaperPage: vi.fn(),
  state: vi.fn(),
  upload: vi.fn(),
  publicEdition: vi.fn(),
  notes: vi.fn(),
}));
vi.mock('components/reader/api', () => ({ readerApi: mocks }));
beforeEach(() => {
  mocks.completeReading.mockReset().mockResolvedValue({});
  mocks.updatePaperPage.mockReset().mockResolvedValue({});
  mocks.state.mockReset().mockResolvedValue(null);
  mocks.upload.mockReset().mockResolvedValue({});
  mocks.publicEdition.mockReset().mockResolvedValue({ activeBookId: 'id' });
  mocks.notes.mockReset().mockResolvedValue([]);
});
vi.mock('./addBookNote', () => ({ default: () => null }));
vi.mock('./BookNotes', () => ({ default: () => <div role="dialog">Quotes</div> }));
vi.mock('../../../bookOpinion/addBookOpinion', () => ({
  default: ({ onAddBookOpinion }: any) => (
    <button onClick={() => mocks.saveReview().then(onAddBookOpinion)}>Save review</button>
  ),
}));
vi.mock('../../../bookOpinion/bookOpinionView', () => ({ default: () => null }));
import ActiveBookForList from './index';
import { instanceAxios } from 'api/instanceAxios';

afterEach(cleanup);

test('shows the available external cover for a shelf book with no saved image', () => {
  const activeBook = {
    ...book,
    book: { ...book.book, coverUrl: null, openLibraryCoverId: 345 },
  };
  render(
    <MemoryRouter>
      <ActiveBookForList activeBook={activeBook} refreshBooks={() => {}} />
    </MemoryRouter>,
  );
  expect(screen.getByRole('img', { name: 'Book' }).getAttribute('src')).toContain(
    '/b/id/345-M.jpg',
  );
});
test('shows percentage without page controls for an EPUB with no page count', () => {
  const book = {
    id: 'id',
    hasFile: true,
    readingFraction: 0.35,
    timeOfUpdate: '2026-01-01T00:00:00Z',
    book: {
      id: 'b',
      title: 'An EPUB',
      coverUrl: null,
      averageRating: 0,
      hasOpinion: false,
      bookOpinionCount: 0,
    },
  };
  render(
    <MemoryRouter>
      <ActiveBookForList activeBook={book} refreshBooks={() => {}} />
    </MemoryRouter>,
  );
  expect(screen.queryByRole('button', { name: 'Мои впечатления' })).toBeNull();
  expect(screen.getAllByText('35%')).toHaveLength(1);
  expect(screen.queryByText('35% read')).toBeNull();
  expect(screen.queryByText('Обновить прогресс')).toBeNull();
  expect(screen.queryByText(/pages read/)).toBeNull();
});

const book = {
  id: 'id',
  hasFile: false,
  readingFraction: 0.35,
  timeOfUpdate: '2026-01-01T00:00:00Z',
  book: {
    id: 'b',
    title: 'Book',
    coverUrl: null,
    averageRating: 0,
    hasOpinion: false,
    bookOpinionCount: 0,
  },
};
const show = (hasFile = false, refreshBooks = vi.fn()) =>
  render(
    <MemoryRouter>
      <ActiveBookForList activeBook={{ ...book, hasFile }} refreshBooks={refreshBooks} />
    </MemoryRouter>,
  );

async function openCompletion() {
  fireEvent.click(screen.getByRole('button', { name: 'Другие действия с книгой' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Отметить как прочитанную' }));

  return screen.findByRole('button', { name: 'Отметить как прочитанную' });
}

test('confirms completion of the current reading before refreshing the shelf and diary', async () => {
  const refresh = vi.fn();
  show(true, refresh);
  const confirm = await openCompletion();
  expect(mocks.completeReading).not.toHaveBeenCalled();
  expect(screen.getByText(/100%.*статистику за сегодня/)).toBeTruthy();
  fireEvent.click(confirm);
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(mocks.completeReading).toHaveBeenCalledWith(book.id, book.timeOfUpdate);
  await waitFor(() => expect(confirm.isConnected).toBe(false));
});

test('lets the reader cancel or retry a paper book completion after a network error', async () => {
  const refresh = vi.fn();
  mocks.completeReading.mockRejectedValueOnce(new Error('offline'));
  render(
    <MemoryRouter>
      <ActiveBookForList activeBook={{ ...book, paperPageCount: 200 }} refreshBooks={refresh} />
    </MemoryRouter>,
  );
  await openCompletion();
  fireEvent.click(screen.getByRole('button', { name: 'Отмена' }));
  expect(mocks.completeReading).not.toHaveBeenCalled();
  const confirm = await openCompletion();
  fireEvent.click(confirm);
  await waitFor(() => expect(mocks.completeReading).toHaveBeenCalledOnce());
  expect(refresh).not.toHaveBeenCalled();
  fireEvent.click(confirm);
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
});

test('refreshes stale progress without reporting a successful completion', async () => {
  const refresh = vi.fn();
  mocks.completeReading.mockRejectedValueOnce({ isAxiosError: true, response: { status: 409 } });
  show(false, refresh);
  const confirm = await openCompletion();
  fireEvent.click(confirm);
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  await waitFor(() => expect(confirm.isConnected).toBe(false));
  expect(screen.getByText('35%')).toBeTruthy();
});

test('uploads a private cover, keeps it after a failed change and restores the catalog cover', async () => {
  const put = vi
    .spyOn(instanceAxios, 'put')
    .mockRejectedValueOnce(new Error('invalid'))
    .mockResolvedValue({} as never);
  const remove = vi.spyOn(instanceAxios, 'delete').mockResolvedValue({} as never);
  onTestFinished(() => {
    put.mockRestore();
    remove.mockRestore();
  });
  const refresh = vi.fn();
  const activeBook = {
    ...book,
    book: { ...book.book, personalCoverUrl: '/private', openLibraryCoverId: 345 },
  };
  render(
    <MemoryRouter>
      <ActiveBookForList activeBook={activeBook} refreshBooks={refresh} />
    </MemoryRouter>,
  );
  expect(screen.getByAltText('Book').getAttribute('src')).toContain('/private');
  const open = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Другие действия с книгой' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Изменить обложку' }));
  };

  await open();
  const file = new File(['cover'], 'cover.jpg', { type: 'image/jpeg' });
  const select = () =>
    fireEvent.change(screen.getByLabelText('Выбрать обложку'), { target: { files: [file] } });
  select();
  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(refresh).not.toHaveBeenCalled();
  expect(put.mock.calls[0][0]).toBe('/api/personal-covers/b');
  expect((put.mock.calls[0][1] as FormData).get('image')).toBe(file);
  select();
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  await open();
  fireEvent.click(await screen.findByRole('button', { name: 'Вернуть обложку из каталога' }));
  await waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));
  expect(remove).toHaveBeenCalledWith('/api/personal-covers/b');
});

test('offers private notes from the book actions even without a file', async () => {
  mocks.notes.mockResolvedValue([{ id: 'note', text: 'My private note' }]);
  show();
  await screen.findByRole('button', { name: 'Добавить файл книги' });
  fireEvent.click(screen.getByRole('button', { name: 'Другие действия с книгой' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Посмотреть личные заметки' }));
  expect(await screen.findByText('My private note')).toBeTruthy();
  expect(mocks.notes).toHaveBeenCalledWith('id');
});

test('shows a retry when private notes cannot be loaded', async () => {
  mocks.notes.mockRejectedValueOnce(new Error('failed')).mockResolvedValueOnce([]);
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Другие действия с книгой' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Посмотреть личные заметки' }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Повторить' }));
  expect(await screen.findByText('Личных заметок пока нет')).toBeTruthy();
});

test('keeps secondary actions in the menu and opens quotes on demand', async () => {
  show(true);
  expect((await screen.findByRole('link', { name: 'Читать' })).getAttribute('href')).toBe(
    '/reader/id',
  );
  expect(screen.queryByText('Выбрать полки')).toBeNull();
  expect(screen.queryByText('Посмотреть цитаты')).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Другие действия с книгой' }));
  expect(await screen.findByRole('menuitem', { name: 'Выбрать полки' })).toBeTruthy();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Посмотреть цитаты' }));
  expect(await screen.findByText('Quotes')).toBeTruthy();
});

test.each([200, null])(
  'opens feedback for a completed book with page count %s',
  async (paperPageCount) => {
    const get = vi
      .spyOn(instanceAxios, 'get')
      .mockResolvedValue({ data: { completed: true, feedback: null, match: null, traits: [] } });
    onTestFinished(() => get.mockRestore());
    render(
      <MemoryRouter>
        <ActiveBookForList
          activeBook={{ ...book, paperPageCount, readingFraction: 1 }}
          refreshBooks={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(get).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Мои впечатления' }));
    expect(await screen.findByText('Что вам запомнилось?')).toBeTruthy();
    expect(get).toHaveBeenCalledWith('/api/dna/books/b?adaptive=true');
  },
);

function openEditor() {
  expect(screen.queryByRole('spinbutton')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Обновить прогресс' }));

  return screen.getByRole('spinbutton', { name: 'Текущая страница' });
}

test.each(['book.pdf', 'book.fb2'])(
  'uploads %s from the active book and refreshes the shelf',
  async (name) => {
    const refresh = vi.fn();
    show(false, refresh);
    expect(mocks.state).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Добавить файл книги' })).toBeTruthy();
    expect(screen.queryByText('Читать')).toBeNull();
    const file = new File(['book'], name);
    fireEvent.change(screen.getByLabelText('Добавить файл книги', { selector: 'input' }), {
      target: { files: [file] },
    });
    await waitFor(() => expect(mocks.upload).toHaveBeenCalledWith('id', file));
    await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
    expect((await screen.findByText('Читать')).closest('a')?.getAttribute('href')).toBe(
      '/reader/id',
    );
  },
);

test('rejects invalid files and reports upload failures', async () => {
  mocks.upload.mockRejectedValueOnce(new Error('failed'));
  show();
  await screen.findByRole('button', { name: 'Добавить файл книги' });
  const input = screen.getByLabelText('Добавить файл книги', { selector: 'input' });
  fireEvent.change(input, { target: { files: [new File(['x'], 'book.txt')] } });
  expect(screen.getByRole('alert').textContent).toContain('Выберите файл PDF, EPUB или FB2');
  expect(mocks.upload).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { files: [new File(['x'], 'book.epub')] } });
  expect((await screen.findByRole('alert')).textContent).toContain('Не удалось загрузить файл');
  expect(screen.getByText('Добавить файл книги')).toBeTruthy();
});

test('opens a completed book without repeating the add dialog and lets the reader retry', async () => {
  const refresh = vi.fn();
  const activeBook = {
    ...book,
    readingFraction: 1,
    book: { ...book.book, publicEditionId: 'edition' },
  };
  mocks.publicEdition.mockRejectedValueOnce({
    isAxiosError: true,
    response: { data: { errorCode: 4105 } },
  });
  render(
    <MemoryRouter>
      <Routes>
        <Route
          path="/"
          element={<ActiveBookForList activeBook={activeBook} refreshBooks={refresh} />}
        />
        <Route path="/reader/id" element={<div>Читалка</div>} />
      </Routes>
    </MemoryRouter>,
  );
  const open = screen.getByRole('button', { name: 'Читать сейчас' });
  fireEvent.click(open);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect((await screen.findByRole('alert')).textContent).toContain('Текст книги больше недоступен');
  expect(refresh).not.toHaveBeenCalled();
  fireEvent.click(open);
  await screen.findByText('Читалка');
  expect(mocks.publicEdition).toHaveBeenCalledWith(book.book.id);
  expect(refresh).toHaveBeenCalledOnce();
});

test('opens the reader when a file is already attached', async () => {
  show(true);
  expect(mocks.state).not.toHaveBeenCalled();
  expect(screen.getByText('Читать')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Добавить файл книги' })).toBeNull();
});

test('clears upload errors when a refreshed shelf shows an attached file', () => {
  const view = (hasFile: boolean) => (
    <MemoryRouter>
      <ActiveBookForList activeBook={{ ...book, hasFile }} refreshBooks={vi.fn()} />
    </MemoryRouter>
  );
  const { rerender } = render(view(false));
  const input = screen.getByLabelText('Добавить файл книги', { selector: 'input' });
  fireEvent.change(input, { target: { files: [new File(['x'], 'book.txt')] } });
  expect(screen.getByRole('alert')).toBeTruthy();
  rerender(view(true));
  expect(screen.getByRole('link', { name: 'Читать' })).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
  rerender(view(false));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByRole('button', { name: 'Добавить файл книги' })).toBeTruthy();
});

test('saving a review cannot restore outdated file and progress data', async () => {
  const refresh = vi.fn();
  let finish!: () => void;
  mocks.saveReview.mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
  const view = (hasFile: boolean, readingFraction: number) => (
    <MemoryRouter>
      <ActiveBookForList
        activeBook={{ ...book, hasFile, readingFraction }}
        refreshBooks={refresh}
      />
    </MemoryRouter>
  );
  const { rerender } = render(view(false, 0.35));
  fireEvent.click(screen.getByRole('button', { name: 'Другие действия с книгой' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Добавить отзыв' }));
  fireEvent.click(screen.getByText('Save review'));
  rerender(view(true, 0.8));
  finish();
  await waitFor(() => expect(screen.queryByText('Save review')).toBeNull());
  expect(refresh).toHaveBeenCalledOnce();
  expect(screen.getByText('80%')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Читать' })).toBeTruthy();
});

test('tracks paper pages on the shelf and refreshes the list after saving', async () => {
  const refresh = vi.fn();
  const view = (fraction: number) => (
    <MemoryRouter>
      <ActiveBookForList
        activeBook={{ ...book, paperPageCount: 200, readingFraction: fraction }}
        refreshBooks={refresh}
      />
    </MemoryRouter>
  );
  const { rerender } = render(view(0.35));
  expect(mocks.state).not.toHaveBeenCalled();
  const page = openEditor();
  const save = screen.getByRole('button', { name: 'Сохранить' });
  expect(page).toHaveProperty('value', '70');
  fireEvent.change(page, { target: { value: '200' } });
  fireEvent.click(save);
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(mocks.updatePaperPage).toHaveBeenCalledWith('id', 200, book.timeOfUpdate);
  rerender(view(199 / 200));
  expect(screen.getByText('99%')).toBeTruthy();
  rerender(view(1));
  expect(screen.getByText('Страница 200 из 200')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Другие действия с книгой' }));
  await screen.findByRole('menuitem', { name: 'Выбрать полки' });
  expect(screen.queryByRole('menuitem', { name: 'Отметить как прочитанную' })).toBeNull();
  expect(openEditor()).toHaveProperty('value', '200');
});

test.each([
  [0.35, '0'],
  [1, '199'],
])('lets the user correct paper progress from %s to page %s', async (fraction, corrected) => {
  const refresh = vi.fn();
  render(
    <MemoryRouter>
      <ActiveBookForList
        activeBook={{ ...book, paperPageCount: 200, readingFraction: fraction }}
        refreshBooks={refresh}
      />
    </MemoryRouter>,
  );
  const page = openEditor();
  const save = screen.getByRole('button', { name: 'Сохранить' });
  expect(save).toHaveProperty('disabled', true);
  for (const value of ['', '-1', '1.5', '201']) {
    fireEvent.change(page, { target: { value } });
    expect(save).toHaveProperty('disabled', true);
  }

  fireEvent.change(page, { target: { value: corrected } });
  fireEvent.click(save);
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(mocks.updatePaperPage).toHaveBeenCalledWith('id', Number(corrected), book.timeOfUpdate);
});

test('uses the version from the start of editing if the shelf refreshes before saving', async () => {
  const refresh = vi.fn();
  const view = (readingFraction: number, timeOfUpdate: string) => (
    <MemoryRouter>
      <ActiveBookForList
        activeBook={{ ...book, paperPageCount: 100, readingFraction, timeOfUpdate }}
        refreshBooks={refresh}
      />
    </MemoryRouter>
  );
  const { rerender } = render(view(0.3, book.timeOfUpdate));
  fireEvent.change(openEditor(), {
    target: { value: '80' },
  });
  rerender(view(0.9, '2026-01-02T00:00:00Z'));
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить' }));
  await waitFor(() => expect(refresh).toHaveBeenCalledOnce());
  expect(mocks.updatePaperPage).toHaveBeenCalledWith('id', 80, book.timeOfUpdate);
});

test('keeps the entered paper page when a save fails offline', async () => {
  const refresh = vi.fn();
  mocks.updatePaperPage.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({});
  render(
    <MemoryRouter>
      <ActiveBookForList activeBook={{ ...book, paperPageCount: 100 }} refreshBooks={refresh} />
    </MemoryRouter>,
  );
  const page = openEditor();
  const save = screen.getByRole('button', { name: 'Сохранить' });
  fireEvent.change(page, { target: { value: '58' } });
  fireEvent.click(save);
  await waitFor(() => expect(page).toHaveProperty('disabled', false));
  expect(page).toHaveProperty('value', '58');
  expect(refresh).not.toHaveBeenCalled();
  fireEvent.click(save);
  await waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(mocks.updatePaperPage).toHaveBeenLastCalledWith('id', 58, book.timeOfUpdate);
});

test('keeps the progress indicator below completion on page 199 of 200', async () => {
  render(
    <MemoryRouter>
      <ActiveBookForList
        activeBook={{ ...book, readingFraction: 199 / 200 }}
        refreshBooks={() => {}}
      />
    </MemoryRouter>,
  );
  await screen.findByRole('button', { name: 'Добавить файл книги' });
  const progress = screen.getByRole('progressbar');
  const value = Number(progress.getAttribute('aria-valuenow'));
  expect(value).toBeGreaterThanOrEqual(99);
  expect(value).toBeLessThan(100);
});

test('discards a pending deadline when another tab starts a new reading', async () => {
  const view = (number: number) => (
    <MemoryRouter>
      <ActiveBookForList
        activeBook={book}
        refreshBooks={vi.fn()}
        today="2026-12-17"
        entry={{
          number,
          activeBookId: book.id,
          history:
            number > 1
              ? [{ number: 1, started: '2026-12-10', finished: '2026-12-16', seconds: 0 }]
              : [],
          deadline: null,
          forecast: null,
          dailyFraction: null,
          pageCount: null,
        }}
      />
    </MemoryRouter>
  );
  const { rerender } = render(view(1));
  fireEvent.click(screen.getByRole('button', { name: 'Другие действия с книгой' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'Закончить к дате' }));
  fireEvent.change(screen.getByLabelText('Когда хотите закончить книгу?'), {
    target: { value: '2026-12-31' },
  });
  rerender(view(2));
  expect(screen.getByRole('button', { name: 'Мои впечатления' })).toBeTruthy();
  expect(screen.queryByRole('dialog')).toBeNull();
});
