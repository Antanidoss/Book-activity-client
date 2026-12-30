// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { Modal } from 'antd';
import { instanceAxios } from 'api';
import { translate } from 'app/language';
import { TimerProvider } from 'components/readingTimer';
import { render, screen, waitFor, fireEvent, cleanup, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  state: vi.fn(),
  pdf: vi.fn(),
  epub: vi.fn(),
  file: vi.fn(),
  notes: vi.fn(),
  upload: vi.fn(),
  deleteFile: vi.fn(),
  position: vi.fn(),
  addNote: vi.fn(),
  updateNote: vi.fn(),
  deleteNote: vi.fn(),
}));
vi.mock('store', () => ({
  userSelectors: { curUser: vi.fn() },
  useAppSelector: () => ({ id: 'user' }),
}));
vi.mock('./api', () => ({ readerApi: mocks }));
vi.mock('./EpubDocument', () => ({
  get epubFormat() {
    mocks.epub();

    return { name: 'epub' };
  },
}));
vi.mock('./PdfDocument', () => ({
  get pdfFormat() {
    mocks.pdf();

    return { name: 'pdf' };
  },
}));
vi.mock('./BookViewer', () => ({
  default: function MockBookViewer({
    children,
    format,
    targetPosition,
    onLocation,
    onPosition,
    onRangeError,
    onSelection,
  }: {
    children: (hasSlider: boolean) => React.ReactNode;
    format: { name: string };
    targetPosition: { position: string } | null;
    onLocation: (position: string, fraction: number) => void;
    onPosition: (position: string) => void;
    onRangeError: () => void;
    onSelection: (text: string, rect: DOMRect) => void;
  }) {
    const [scroll, setScroll] = React.useState(false);
    if (format.name === 'epub')
      return (
        <>
          {children(true)}
          <iframe title="Chapter" />
          <button onClick={() => onPosition('epubcfi(/6/4!/4/2)')}>Turn while indexing</button>
          {targetPosition && (
            <button onClick={() => onLocation(targetPosition.position, 0.6)}>
              Finish indexing
            </button>
          )}
          <button onClick={() => onLocation('epub:1:3', 0.4)}>Read EPUB passage</button>
        </>
      );
    const onPage = (page: number, total: number) => onLocation('page:' + page, page / total);

    return (
      <>
        {children(true)}
        {targetPosition && <span>{targetPosition.position}</span>}
        <div className="reader-viewer-toolbar" data-scroll={scroll}>
          <label>
            <input type="checkbox" checked={scroll} onChange={(e) => setScroll(e.target.checked)} />{' '}
            Scroll through pages
          </label>
          <button data-reader-turn="previous" onClick={() => onPage(1, 10)}>
            Previous
          </button>
          <button data-reader-turn="next" onClick={() => onPage(3, 10)}>
            Next
          </button>
        </div>
        <div
          className="reader-view"
          onMouseUp={() => {
            const selection = window.getSelection();
            if (selection?.rangeCount)
              onSelection(selection.toString(), selection.getRangeAt(0).getBoundingClientRect());
          }}
        >
          Selectable passage
        </div>
        <button onClick={() => onPage(5, 10)}>Read page five</button>
        <button onClick={onRangeError}>Fail range</button>
        <button onClick={() => onPage(2, 10)}>Return to page two</button>
      </>
    );
  },
}));
import Reader from './index';

afterEach(() => {
  Modal.destroyAll();
  cleanup();
  vi.unstubAllGlobals();
});
beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  localStorage.setItem('reader-tour:user', 'seen');
  mocks.state.mockResolvedValue({
    version: 'file-v1',
    fileName: 'book.pdf',
    position: 'page:2',
    positionVersion: 'position-v1',
  });
  mocks.file.mockResolvedValue({ data: new ArrayBuffer(1) });
  mocks.notes.mockResolvedValue([]);
  mocks.position.mockResolvedValue({ positionVersion: 'position-v2' });
  mocks.addNote.mockResolvedValue({});
  mocks.deleteFile.mockResolvedValue({});
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };

  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };

  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});

function open() {
  return render(
    <MemoryRouter initialEntries={['/reader/book-id']}>
      <Routes>
        <Route path="/reader/:activeBookId" element={<Reader />} />
      </Routes>
    </MemoryRouter>,
  );
}

test('keeps the generic header when an older server omits the book title', async () => {
  open();
  await screen.findByText('Read page five');
  expect(screen.getByText('Читалка')).toBeTruthy();
  expect(screen.queryByText('book.pdf')).toBeNull();
  expect(document.querySelector('.reader-status')).toBeNull();
});

test.each(['pdf', 'epub'] as const)(
  'loads only the %s viewer while the file is still in flight',
  async (format) => {
    mocks.state.mockResolvedValue({ version: 'v1', fileName: 'book.' + format });
    mocks.file.mockReturnValueOnce(new Promise(() => {}));
    open();
    await waitFor(() => expect(mocks[format]).toHaveBeenCalledOnce());
    expect(mocks[format === 'pdf' ? 'epub' : 'pdf']).not.toHaveBeenCalled();
    expect(mocks.file).toHaveBeenCalledWith('book-id', 'v1', format === 'pdf');
  },
);

test('recovers a turn before EPUB indexing and saves only the calculated progress', async () => {
  mocks.state.mockResolvedValue({ version: 'v1', fileName: 'book.epub', readingNumber: 2 });
  const reader = open();
  fireEvent.click(await screen.findByText('Turn while indexing'));
  reader.unmount();
  expect(JSON.parse(localStorage.getItem('reader-position:book-id')!)).toEqual({
    position: 'epubcfi(/6/4!/4/2)',
    fileVersion: 'v1',
    readingNumber: 2,
  });
  sessionStorage.clear();
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'С этого устройства' }));
  const ready = await screen.findByText('Finish indexing');
  expect(mocks.position).not.toHaveBeenCalled();
  fireEvent.click(ready);
  fireEvent(window, new Event('pagehide'));
  await waitFor(() =>
    expect(mocks.position).toHaveBeenCalledWith(
      'book-id',
      expect.objectContaining({ version: 'v1' }),
      'epubcfi(/6/4!/4/2)',
      0.6,
    ),
  );
});

test('retrying the same PDF waits for a decision before saving the previous page', async () => {
  open();
  fireEvent.click(await screen.findByText('Read page five'));
  fireEvent.click(screen.getByText('Fail range'));
  fireEvent.click(screen.getByText('Повторить загрузку'));
  await screen.findByRole('button', { name: 'С этого устройства · стр. 5' });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 850)));
  expect(mocks.position).not.toHaveBeenCalled();
  expect(localStorage.getItem('reader-position:book-id')).toContain('page:5');
});

test('a late response from the failed PDF viewer cannot discard a newer draft', async () => {
  let complete!: () => void;
  mocks.position.mockReturnValueOnce(
    new Promise((resolve) => {
      complete = () => resolve({ positionVersion: 'position-v2' });
    }),
  );
  open();
  fireEvent.click(await screen.findByText('Read page five'));
  fireEvent(window, new Event('pagehide'));
  expect(mocks.position).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByText('Next'));
  fireEvent.click(screen.getByText('Fail range'));
  mocks.state.mockResolvedValue({
    version: 'file-v1',
    fileName: 'book.pdf',
    position: 'page:5',
    positionVersion: 'position-v2',
  });
  fireEvent.click(screen.getByText('Повторить загрузку'));
  await screen.findByRole('button', { name: 'С этого устройства · стр. 3' });
  await act(async () => complete());
  expect(localStorage.getItem('reader-position:book-id')).toContain('page:3');
  expect(mocks.position).toHaveBeenCalledOnce();
});

test('rechecks the version and selects the new format after interrupted PDF loading', async () => {
  open();
  fireEvent.click(await screen.findByText('Fail range'));
  expect(screen.queryByText('Read page five')).toBeNull();
  mocks.state.mockResolvedValue({ version: 'v2', fileName: 'book.EPUB' });
  fireEvent.click(screen.getByText('Повторить загрузку'));
  expect(await screen.findByText('Read EPUB passage')).toBeTruthy();
  expect(mocks.file).toHaveBeenLastCalledWith('book-id', 'v2', false);
});

test.each(['pdf', 'epub'])(
  'starts timing %s only after the introduction closes',
  async (format) => {
    localStorage.removeItem('reader-tour:user');
    mocks.state.mockResolvedValue({
      version: 'file-v1',
      fileName: 'book.' + format,
      readingNumber: 3,
    });
    const load = vi.spyOn(instanceAxios, 'get').mockResolvedValue({ data: null });
    const save = vi.spyOn(instanceAxios, 'post').mockResolvedValue({ status: 204 });
    try {
      render(
        <TimerProvider>
          <MemoryRouter initialEntries={['/reader/book-id']}>
            <Routes>
              <Route path="/reader/:activeBookId" element={<Reader />} />
            </Routes>
          </MemoryRouter>
        </TimerProvider>,
      );
      const start = await screen.findByRole('button', { name: 'Пропустить' });
      expect(save).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: translate('Start reading timer') })).toBeNull();
      await act(async () => {
        fireEvent.click(start);
      });
      expect(save).toHaveBeenCalledWith(
        '/api/reader/timer/activity/book-id',
        null,
        expect.objectContaining({
          params: {
            fileVersion: 'file-v1',
            readingNumber: 3,
            seconds: 0,
            sessionId: expect.any(String),
          },
        }),
      );
      fireEvent.click(screen.getByText(format === 'pdf' ? 'Read page five' : 'Read EPUB passage'));
      fireEvent(window, new Event('pagehide'));
      expect(mocks.position.mock.calls[0][1]).toMatchObject({ sessionId: expect.any(String) });
      expect(save.mock.calls[0][2]).toMatchObject({
        params: { sessionId: mocks.position.mock.calls[0][1].sessionId },
      });
    } finally {
      cleanup();
      load.mockRestore();
      save.mockRestore();
    }
  },
);

test('finishing the reader timer waits for the last page to be saved', async () => {
  let resolve!: (result: { positionVersion: string }) => void;
  mocks.position.mockReturnValueOnce(
    new Promise((done) => {
      resolve = done;
    }),
  );
  const session = {
    id: 'timer',
    activeBookId: 'book-id',
    version: 1,
    paused: true,
    elapsedSeconds: 120,
    progress: 0.5,
    startProgress: 0.2,
    paperPageCount: null,
    title: 'Snow',
  };
  const load = vi.spyOn(instanceAxios, 'get').mockResolvedValue({ data: session });
  const finish = vi.spyOn(instanceAxios, 'post').mockResolvedValue({ data: session });
  try {
    render(
      <TimerProvider>
        <MemoryRouter initialEntries={['/reader/book-id']}>
          <Routes>
            <Route path="/reader/:activeBookId" element={<Reader />} />
          </Routes>
        </MemoryRouter>
      </TimerProvider>,
    );
    fireEvent.click(await screen.findByText('Read page five'));
    fireEvent.click(await screen.findByText('02:00'));
    fireEvent.click(await screen.findByText(translate('Finish session')));
    await waitFor(() => expect(mocks.position).toHaveBeenCalledOnce());
    expect(finish).not.toHaveBeenCalled();
    await act(async () => resolve({ positionVersion: 'saved' }));
    expect(finish).toHaveBeenCalledWith('/api/reader/timer/timer/finish', null, {
      params: { version: 1 },
    });
  } finally {
    load.mockRestore();
    finish.mockRestore();
  }
});

test('opens the book if notes fail, and retries notes without losing a draft', async () => {
  const note = { id: 'one', version: 'v1', text: 'Saved note', fileVersion: null, position: null };
  mocks.notes.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([note]);
  open();
  expect(await screen.findByText('Read page five')).toBeTruthy();
  await openNotes();
  expect(screen.getByText('Не удалось загрузить личные заметки.')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Текст заметки'), { target: { value: 'Draft' } });
  fireEvent.click(screen.getByText('Повторить загрузку заметок'));
  expect(await screen.findByText('Saved note')).toBeTruthy();
  expect(screen.queryByText('Не удалось загрузить личные заметки.')).toBeNull();
  expect(screen.getByLabelText('Текст заметки')).toHaveProperty('value', 'Draft');
});

test('opens the book while the notes request is still pending', async () => {
  mocks.notes.mockReturnValueOnce(new Promise(() => {}));
  open();
  expect(await screen.findByText('Read page five')).toBeTruthy();
});

test.each([401, 403, 404])(
  'closes the book if a delayed notes response denies access (%i)',
  async (status) => {
    let reject!: (error: unknown) => void;
    mocks.notes.mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = fail;
      }),
    );
    open();
    await screen.findByText('Read page five');
    await act(async () => reject({ response: { status } }));
    await waitFor(() => expect(screen.queryByText('Read page five')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Посмотреть личные заметки' })).toBeNull();
  },
);

test('ignores an obsolete notes error after a newer successful refresh', async () => {
  let reject!: (error: unknown) => void;
  mocks.notes
    .mockReturnValueOnce(
      new Promise((_, fail) => {
        reject = fail;
      }),
    )
    .mockResolvedValueOnce([]);
  open();
  await screen.findByText('Read page five');
  await openNotes();
  fireEvent.change(screen.getByLabelText('Текст заметки'), { target: { value: 'Draft' } });
  fireEvent.click(screen.getByRole('button', { name: 'Добавить личную заметку' }));
  await waitFor(() => expect(mocks.notes).toHaveBeenCalledTimes(2));
  await act(async () => reject({ response: { status: 404 } }));
  expect(screen.getByText('Read page five')).toBeTruthy();
});

test('does not offer upload for an unverified book when both notes and file state are unavailable', async () => {
  mocks.notes.mockRejectedValueOnce(new Error('offline'));
  mocks.state.mockResolvedValueOnce(null);
  open();
  expect(await screen.findByText('Не удалось загрузить читалку.')).toBeTruthy();
  expect(screen.queryByText('Добавьте файл книги на странице активных книг.')).toBeNull();
});

test('skips duplicate PDF drafts and clears a pending turn only once when scrolling back', async () => {
  open();
  const next = await screen.findByText('Read page five');
  const current = screen.getByText('Return to page two');
  const write = vi.spyOn(Storage.prototype, 'setItem');
  const remove = vi.spyOn(Storage.prototype, 'removeItem');
  try {
    fireEvent.click(current);
    expect(remove).not.toHaveBeenCalledWith('reader-position:book-id');
    fireEvent.click(next);
    fireEvent.click(next);
    const drafts = ([key]: [string, ...unknown[]]) => key === 'reader-position:book-id';
    expect(write.mock.calls.filter(drafts)).toHaveLength(2);
    fireEvent.click(current);
    fireEvent.click(current);
    expect(remove.mock.calls.filter(drafts)).toHaveLength(2);
    fireEvent(window, new Event('pagehide'));
    expect(mocks.position).not.toHaveBeenCalled();
  } finally {
    write.mockRestore();
    remove.mockRestore();
  }
});

test('saves a pending reading position when leaving the reader', async () => {
  const reader = open();
  fireEvent.click(await screen.findByText('Read page five'));
  reader.unmount();
  await waitFor(() =>
    expect(mocks.position).toHaveBeenCalledWith(
      'book-id',
      expect.objectContaining({ positionVersion: 'position-v1' }),
      'page:5',
      0.5,
    ),
  );
});

test('flushes a pending position when the page is hidden for navigation', async () => {
  open();
  fireEvent.click(await screen.findByText('Read page five'));
  fireEvent(window, new Event('pagehide'));
  await waitFor(() =>
    expect(mocks.position).toHaveBeenCalledWith(
      'book-id',
      expect.objectContaining({ positionVersion: 'position-v1' }),
      'page:5',
      0.5,
    ),
  );
});

const otherDevice = {
  version: 'file-v1',
  fileName: 'book.pdf',
  position: 'page:22',
  positionVersion: 'position-pc',
};

const resume = () => fireEvent(document, new Event('visibilitychange'));

test('offers the other device’s position on resume and jumps only after confirmation', async () => {
  open();
  await screen.findByText('Selectable passage');
  mocks.state.mockResolvedValue(otherDevice);
  resume();
  const jump = await screen.findByRole('button', { name: 'Перейти' });
  expect(screen.queryByText('page:22')).toBeNull();
  fireEvent.click(jump);
  expect(await screen.findByText('page:22')).toBeTruthy();
  expect(mocks.file).toHaveBeenCalledOnce();
  expect(mocks.position).not.toHaveBeenCalled();
});

test('staying keeps the local page without overwriting the other device until navigation', async () => {
  open();
  await screen.findByText('Selectable passage');
  mocks.state.mockResolvedValue(otherDevice);
  resume();
  fireEvent.click(await screen.findByRole('button', { name: 'Остаться здесь' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Перейти' })).toBeNull());
  await act(async () => {
    resume();
  });
  expect(screen.queryByText('page:22')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Перейти' })).toBeNull();
  expect(mocks.position).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Next'));
  fireEvent(window, new Event('pagehide'));
  await waitFor(() =>
    expect(mocks.position).toHaveBeenCalledWith(
      'book-id',
      expect.objectContaining({ positionVersion: 'position-pc' }),
      'page:3',
      0.3,
    ),
  );
});

test('saves a different page reached while the previous position is still saving', async () => {
  let finish!: (result: { positionVersion: string }) => void;
  mocks.position.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  open();
  fireEvent.click(await screen.findByText('Next'));
  fireEvent(window, new Event('pagehide'));
  fireEvent.click(screen.getByText('Return to page two'));
  await act(async () => finish({ positionVersion: 'saved' }));
  expect(mocks.position).toHaveBeenCalledTimes(2);
  expect(mocks.position).toHaveBeenLastCalledWith(
    'book-id',
    expect.objectContaining({ positionVersion: 'saved' }),
    'page:2',
    0.2,
  );
});

test('checks for a newer position after a suspended save completes on resume', async () => {
  let finish!: (result: { positionVersion: string }) => void;
  mocks.position.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  open();
  fireEvent.click(await screen.findByText('Next'));
  fireEvent(window, new Event('pagehide'));
  mocks.state.mockResolvedValue(otherDevice);
  resume();
  expect(mocks.state).toHaveBeenCalledOnce();
  await act(async () => finish({ positionVersion: 'phone' }));
  expect(await screen.findByRole('button', { name: 'Перейти' })).toBeTruthy();
});

test('ignores a late resume result if reading continued during the request', async () => {
  open();
  const next = await screen.findByText('Next');
  let finish!: (value: typeof otherDevice) => void;
  mocks.state.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  resume();
  fireEvent.click(next);
  await act(async () => finish(otherDevice));
  expect(screen.queryByRole('button', { name: 'Перейти' })).toBeNull();
  expect(sessionStorage.getItem('reader-position:book-id')).toContain('page:3');
});

test('ignores unavailable, replaced and restarted books on resume', async () => {
  open();
  await screen.findByText('Selectable passage');
  mocks.state
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ ...otherDevice, version: 'file-v2' })
    .mockResolvedValueOnce({ ...otherDevice, readingNumber: 2 });
  for (let i = 0; i < 4; i++) {
    await act(async () => {
      resume();
    });
    expect(screen.queryByRole('button', { name: 'Перейти' })).toBeNull();
  }

  expect(mocks.state).toHaveBeenCalledTimes(5);
  expect(mocks.position).not.toHaveBeenCalled();
});

test('hiding the reader saves immediately and resuming does not replace a failed save', async () => {
  mocks.position.mockRejectedValue(new Error('offline'));
  open();
  fireEvent.click(await screen.findByText('Next'));
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  try {
    await act(async () => {
      resume();
    });
    expect(mocks.position).toHaveBeenCalledOnce();
    hidden.mockReturnValue(false);
    await act(async () => {
      resume();
    });
    expect(mocks.state).toHaveBeenCalledOnce();
    expect(sessionStorage.getItem('reader-position:book-id')).toContain('page:3');
  } finally {
    hidden.mockRestore();
  }
});

test('recovers a position after its tab closes while offline', async () => {
  mocks.position.mockRejectedValue(new Error('offline'));
  const reader = open();
  fireEvent.click(await screen.findByText('Read page five'));
  reader.unmount();
  sessionStorage.clear();
  open();
  expect(await screen.findByRole('button', { name: 'С этого устройства · стр. 5' })).toBeTruthy();
});

test('clears a saved durable draft when session storage is unavailable', async () => {
  const setItem = Storage.prototype.setItem;
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
    this: Storage,
    key,
    value,
  ) {
    if (this === sessionStorage) throw new Error('disabled');
    setItem.call(this, key, value);
  });
  try {
    const reader = open();
    fireEvent.click(await screen.findByText('Read page five'));
    expect(localStorage.getItem('reader-position:book-id')).toContain('page:5');
    reader.unmount();
    await waitFor(() => expect(localStorage.getItem('reader-position:book-id')).toBeNull());
  } finally {
    spy.mockRestore();
  }
});

test('does not clear a newer draft written in another tab', async () => {
  const reader = open();
  fireEvent.click(await screen.findByText('Read page five'));
  localStorage.setItem(
    'reader-position:book-id',
    JSON.stringify({ position: 'page:7', fraction: 0.7, fileVersion: 'file-v1' }),
  );
  reader.unmount();
  await waitFor(() => expect(mocks.position).toHaveBeenCalled());
  expect(localStorage.getItem('reader-position:book-id')).toContain('page:7');
});

async function openNotes() {
  fireEvent.click(await screen.findByRole('button', { name: 'Посмотреть личные заметки' }));
}

test('shows private notes without a link to a book position', async () => {
  mocks.notes.mockResolvedValue([
    { id: 'note', text: 'My note', fileVersion: 'file-v1', position: 'page:2' },
  ]);
  open();
  await openNotes();
  expect(await screen.findByRole('dialog', { name: 'Личные заметки' })).toBeTruthy();
  expect(screen.getByText('My note').closest('.ant-card')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Go to position' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Изменить' })).toBeTruthy();
});

test('explains controls once and supports keyboard, wheel and hidden panels', async () => {
  localStorage.removeItem('reader-tour:user');
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'Пропустить' }));
  expect(localStorage.getItem('reader-tour:user')).toBe('seen');
  fireEvent.keyDown(document, { key: 'ArrowRight' });
  expect(sessionStorage.getItem('reader-position:book-id')).toContain('page:3');
  fireEvent.wheel(document, { deltaY: -100 });
  expect(sessionStorage.getItem('reader-position:book-id')).toContain('page:1');
  fireEvent.click(screen.getByLabelText('Скрыть панели (Ctrl — показать)'));
  expect(document.querySelector('.reader-panels-hidden')).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Control' });
  expect(document.querySelector('.reader-panels-hidden')).toBeNull();
});

test('a swipe turns the page after selection but not while selecting text', async () => {
  open();
  const page = await screen.findByText('Selectable passage');
  const selection = document.getSelection()!;
  const start = () => fireEvent.touchStart(page, { touches: [{ clientX: 300, clientY: 50 }] });
  const finish = () => {
    fireEvent.touchMove(page, { touches: [{ clientX: 150, clientY: 50 }] });
    fireEvent.touchEnd(page, { changedTouches: [{ clientX: 100, clientY: 50 }] });
  };

  start();
  selection.selectAllChildren(page);
  finish();
  expect(sessionStorage.getItem('reader-position:book-id')).toBeNull();
  expect(selection.toString()).toBe('Selectable passage');

  start();
  selection.extend(page.firstChild!, 10);
  finish();
  expect(sessionStorage.getItem('reader-position:book-id')).toBeNull();
  expect(selection.toString()).toBe('Selectable');

  start();
  finish();
  expect(sessionStorage.getItem('reader-position:book-id')).toContain('page:3');
  expect(selection.rangeCount).toBe(0);
});

test('horizontal swipes pan an enlarged PDF without turning the page', async () => {
  open();
  const page = await screen.findByText('Selectable passage');
  page.setAttribute('data-reader-page', '2');
  Object.defineProperties(page, { clientWidth: { value: 390 }, scrollWidth: { value: 488 } });
  fireEvent.touchStart(page, { touches: [{ clientX: 300, clientY: 50 }] });
  fireEvent.touchEnd(page, { changedTouches: [{ clientX: 100, clientY: 50 }] });
  expect(sessionStorage.getItem('reader-position:book-id')).toBeNull();
  page.scrollLeft = 98;
  fireEvent.touchStart(page, { touches: [{ clientX: 300, clientY: 50 }] });
  fireEvent.touchEnd(page, { changedTouches: [{ clientX: 100, clientY: 50 }] });
  expect(sessionStorage.getItem('reader-position:book-id')).toContain('page:3');
});

test('on wide screens taps toggle controls and swipes navigate', async () => {
  open();
  const page = await screen.findByText('Selectable passage');
  const gesture = (from: number, to: number) => {
    fireEvent.touchStart(page, { touches: [{ clientX: from, clientY: 50 }] });
    fireEvent.touchEnd(page, { changedTouches: [{ clientX: to, clientY: 50 }] });
  };

  gesture(900, 900);
  expect(document.querySelector('.reader-panels-hidden')).toBeTruthy();
  gesture(100, 100);
  expect(document.querySelector('.reader-panels-hidden')).toBeNull();
  expect(sessionStorage.getItem('reader-position:book-id')).toBeNull();
  gesture(700, 660);
  expect(sessionStorage.getItem('reader-position:book-id')).toContain('page:3');
  gesture(512, 512);
  expect(document.querySelector('.reader-panels-hidden')).toBeTruthy();
});

test('keeps wheel scrolling in scroll mode and leaves form arrow keys alone', async () => {
  open();
  await screen.findByText('Selectable passage');
  fireEvent.click(screen.getByLabelText('Scroll through pages'));
  fireEvent.wheel(document, { deltaY: 100 });
  await openNotes();
  fireEvent.keyDown(screen.getByLabelText('Текст заметки'), { key: 'ArrowRight' });
  expect(sessionStorage.getItem('reader-position:book-id')).toBeNull();
});

test('saves page progress with the file version', async () => {
  open();
  fireEvent.click(await screen.findByText('Read page five'));
  await waitFor(
    () =>
      expect(mocks.position).toHaveBeenCalledWith(
        'book-id',
        expect.objectContaining({ version: 'file-v1', positionVersion: 'position-v1' }),
        'page:5',
        0.5,
      ),
    { timeout: 2500 },
  );
  expect(mocks.file).toHaveBeenCalledWith('book-id', 'file-v1', true);
  expect(sessionStorage.getItem('reader-position:book-id')).toBeNull();
});

test('keeps a note in the form when saving fails', async () => {
  mocks.addNote.mockRejectedValue(new Error('network'));
  open();
  await openNotes();
  const input = await screen.findByLabelText('Текст заметки');
  fireEvent.change(input, { target: { value: 'A private thought' } });
  fireEvent.click(screen.getByRole('button', { name: 'Добавить личную заметку' }));
  expect(await screen.findByText('Заметка не сохранена. Ваш текст сохранён в форме.')).toBeTruthy();
  expect(input).toHaveProperty('value', 'A private thought');
});

test('returning to the saved page before debounce does not record skipped pages', async () => {
  open();
  fireEvent.click(await screen.findByText('Read page five'));
  fireEvent.click(screen.getByText('Return to page two'));
  await new Promise((resolve) => setTimeout(resolve, 1000));
  expect(mocks.position).not.toHaveBeenCalled();
});
test('does not restore an old reading after a reread starts in another tab', async () => {
  sessionStorage.setItem(
    'reader-position:book-id',
    JSON.stringify({ position: 'page:7', fraction: 0.7, fileVersion: 'file-v1' }),
  );
  open();
  const recover = await screen.findByRole('button', { name: 'С этого устройства · стр. 7' });
  mocks.state.mockResolvedValue({
    fileName: 'book.pdf',
    version: 'file-v1',
    positionVersion: 'new',
    readingNumber: 2,
  });
  fireEvent.click(recover);
  expect(recover).toHaveProperty('disabled', true);
  const account = screen.getByRole('button', { name: /Из аккаунта/ });
  expect(account).toHaveProperty('disabled', true);
  expect(await screen.findByText(/предыдущему прочтению/)).toBeTruthy();
  expect(account).toHaveProperty('disabled', false);
  expect(mocks.position).not.toHaveBeenCalled();
});

test('clears a draft already saved for the same file and reading without asking again', async () => {
  localStorage.setItem(
    'reader-position:book-id',
    JSON.stringify({ position: 'page:2', fraction: 0.2, fileVersion: 'file-v1' }),
  );
  open();
  await screen.findByText('Selectable passage');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(localStorage.getItem('reader-position:book-id')).toBeNull();
  expect(sessionStorage.getItem('reader-position:book-id')).toBeNull();
  expect(mocks.position).not.toHaveBeenCalled();
});

test('shows EPUB draft progress without exposing the internal position', async () => {
  mocks.state.mockResolvedValue({ version: 'v1', fileName: 'book.epub', position: null });
  sessionStorage.setItem(
    'reader-position:book-id',
    JSON.stringify({ position: 'epubcfi(/6/2)', fraction: 0.427, fileVersion: 'v1' }),
  );
  open();
  expect(await screen.findByRole('button', { name: 'С этого устройства · 43%' })).toBeTruthy();
  expect(screen.getByRole('alert').textContent).not.toContain('epubcfi');
  expect(mocks.position).not.toHaveBeenCalled();
});

test('recovers an unsaved position only after the user chooses it', async () => {
  sessionStorage.setItem(
    'reader-position:book-id',
    JSON.stringify({ position: 'page:7', fraction: 0.7, fileVersion: 'file-v1' }),
  );
  open();
  const recover = await screen.findByRole('button', { name: 'С этого устройства · стр. 7' });
  expect(screen.getByRole('button', { name: 'Из аккаунта · стр. 2' })).toBeTruthy();
  expect(screen.getByRole('alert').textContent).toContain('Где продолжить чтение?');
  expect(screen.queryByText(/Найдена несохранённая позиция/)).toBeNull();
  expect(mocks.position).not.toHaveBeenCalled();
  fireEvent.click(recover);
  await waitFor(() =>
    expect(mocks.position).toHaveBeenCalledWith(
      'book-id',
      expect.objectContaining({ version: 'file-v1' }),
      'page:7',
      0.7,
    ),
  );
});
test('offers conflict resolution without discarding the local position', async () => {
  mocks.position.mockResolvedValue(null);
  open();
  fireEvent.click(await screen.findByText('Read page five'));
  expect(
    await screen.findByRole('button', { name: 'С этого устройства · стр. 5' }, { timeout: 2500 }),
  ).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Из аккаунта' })).toBeTruthy();
  expect(sessionStorage.getItem('reader-position:book-id')).toContain('page:5');
});

test('saves EPUB location and attaches private note to it', async () => {
  mocks.state.mockResolvedValue({
    version: 'epub-v1',
    fileName: 'book.epub',
    position: null,
    positionVersion: 'position-v1',
  });
  open();
  fireEvent.click(await screen.findByText('Read EPUB passage'));
  await waitFor(
    () =>
      expect(mocks.position).toHaveBeenCalledWith(
        'book-id',
        expect.objectContaining({ version: 'epub-v1' }),
        'epub:1:3',
        0.4,
      ),
    { timeout: 2500 },
  );
  await openNotes();
  fireEvent.change(screen.getByLabelText('Текст заметки'), {
    target: { value: 'private passage note' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Добавить личную заметку' }));
  await waitFor(() =>
    expect(mocks.addNote).toHaveBeenCalledWith(
      'book-id',
      'private passage note',
      'epub-v1',
      'epub:1:3',
    ),
  );
});

test('retries unsaved progress when the connection returns', async () => {
  mocks.position
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce({ positionVersion: 'new-version' });
  open();
  fireEvent.click(await screen.findByText('Read page five'));
  expect(
    await screen.findByText('Позиция не сохранена. Попробуйте ещё раз.', {}, { timeout: 2500 }),
  ).toBeTruthy();
  fireEvent(window, new Event('online'));
  await waitFor(() => expect(mocks.position).toHaveBeenCalledTimes(2));
});

test('shows the upload prompt and existing private notes when no file is attached', async () => {
  mocks.state.mockResolvedValue(null);
  mocks.notes.mockResolvedValue([
    { id: 'note', text: 'Kept after removal', fileVersion: null, position: null },
  ]);
  open();
  expect(await screen.findByText('Добавьте файл книги на странице активных книг.')).toBeTruthy();
  expect(screen.getByText('Kept after removal')).toBeTruthy();
  expect(mocks.file).not.toHaveBeenCalled();
});

test('preserves edits made while a note is saving', async () => {
  let complete!: () => void;
  mocks.addNote.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      complete = resolve;
    }),
  );
  open();
  await openNotes();
  const input = await screen.findByLabelText('Текст заметки');
  fireEvent.change(input, { target: { value: 'First version' } });
  fireEvent.click(screen.getByRole('button', { name: 'Добавить личную заметку' }));
  fireEvent.change(input, { target: { value: 'New draft' } });
  complete();
  await waitFor(() => expect(mocks.notes).toHaveBeenCalledTimes(2));
  expect(input).toHaveProperty('value', 'New draft');
});

test('does not submit the same note twice while the first request is pending', async () => {
  let complete!: () => void;
  mocks.addNote.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      complete = resolve;
    }),
  );
  open();
  await openNotes();
  const input = await screen.findByLabelText('Текст заметки');
  fireEvent.change(input, { target: { value: 'A private note' } });
  const button = screen.getByRole('button', { name: 'Добавить личную заметку' });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(mocks.addNote).toHaveBeenCalledTimes(1);
  complete();
  await waitFor(() => expect(button).toHaveProperty('disabled', true));
});

test('does not offer file replacement or deletion after opening a book', async () => {
  open();
  await screen.findByText('Read page five');
  expect(screen.queryByText('Файл книги')).toBeNull();
  expect(screen.queryByLabelText('Replace book')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Delete book file' })).toBeNull();
});

test('does not show a previous book or its notes after changing reader routes', async () => {
  mocks.notes.mockImplementation(async (id: string) =>
    id === 'book-id'
      ? [{ id: 'old', text: 'Previous book note', fileVersion: 'file-v1', position: 'page:2' }]
      : [{ id: 'new', text: 'Current book note', fileVersion: null, position: null }],
  );
  mocks.state.mockImplementation(async (id: string) =>
    id === 'book-id'
      ? {
          version: 'file-v1',
          fileName: 'book.pdf',
          position: 'page:2',
          positionVersion: 'position-v1',
        }
      : null,
  );

  function Jump() {
    const navigate = useNavigate();

    return <button onClick={() => navigate('/reader/other-book')}>Other book</button>;
  }

  render(
    <MemoryRouter initialEntries={['/reader/book-id']}>
      <Jump />
      <Routes>
        <Route path="/reader/:activeBookId" element={<Reader />} />
      </Routes>
    </MemoryRouter>,
  );
  await openNotes();
  expect(await screen.findByText('Previous book note')).toBeTruthy();
  fireEvent.click(screen.getByText('Other book'));
  expect(await screen.findByText('Current book note')).toBeTruthy();
  expect(screen.queryByText('Previous book note')).toBeNull();
  expect(screen.queryByText('Read page five')).toBeNull();
  expect(screen.getByText('Добавьте файл книги на странице активных книг.')).toBeTruthy();
});

test('does not clear a different note selected while saving', async () => {
  let complete!: () => void;
  mocks.updateNote.mockReturnValueOnce(
    new Promise<void>((resolve) => {
      complete = resolve;
    }),
  );
  mocks.notes.mockResolvedValue([
    { id: 'one', text: 'First note', fileVersion: 'file-v1', position: 'page:1' },
    { id: 'two', text: 'Second note', fileVersion: 'file-v1', position: 'page:2' },
  ]);
  open();
  await openNotes();
  await screen.findByText('First note');
  fireEvent.click(screen.getAllByRole('button', { name: 'Изменить' })[0]);
  fireEvent.change(screen.getByLabelText('Текст заметки'), { target: { value: 'Edited first' } });
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить изменения' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Изменить' })[1]);
  complete();
  await waitFor(() => expect(mocks.notes).toHaveBeenCalledTimes(2));
  expect(screen.getByLabelText('Текст заметки')).toHaveProperty('value', 'Second note');
  expect(screen.getByText('Отменить редактирование')).toBeTruthy();
});

test('preserves the draft on a note version conflict and reloads before retrying', async () => {
  const original = {
    id: 'one',
    version: 'v1',
    text: 'Original note',
    fileVersion: null,
    position: null,
  };
  const latest = { ...original, version: 'v2', text: 'Changed elsewhere' };
  mocks.notes.mockResolvedValueOnce([original]).mockResolvedValue([latest]);
  mocks.updateNote.mockRejectedValueOnce({ response: { status: 409 } }).mockResolvedValue({});
  open();
  await openNotes();
  await screen.findByText('Original note');
  fireEvent.click(screen.getByRole('button', { name: 'Изменить' }));
  fireEvent.change(screen.getByLabelText('Текст заметки'), { target: { value: 'My draft' } });
  fireEvent.click(screen.getByRole('button', { name: 'Сохранить изменения' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Обновить заметки' }));
  await screen.findByText('Changed elsewhere');
  expect(screen.getByLabelText('Текст заметки')).toHaveProperty('value', 'My draft');
  expect(mocks.updateNote).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Сохранить изменения'));
  await waitFor(() => expect(mocks.updateNote).toHaveBeenCalledTimes(2));
  expect(mocks.updateNote.mock.calls[1][1]).toMatchObject({ id: 'one', version: 'v2' });
});

test('saves continued edits using the version returned after the reader’s own update', async () => {
  let note = { id: 'one', version: 'v1', text: 'Original', fileVersion: null, position: null };
  let finish!: () => void;
  const firstSave = new Promise<void>((resolve) => {
    finish = resolve;
  });
  mocks.notes.mockImplementation(async () => [{ ...note }]);
  mocks.updateNote.mockImplementation(async (_book, submitted, text) => {
    if (submitted.version !== note.version) throw { response: { status: 409 } };
    if (note.version === 'v1') await firstSave;
    note = { ...note, version: note.version === 'v1' ? 'v2' : 'v3', text };

    return { status: 204 };
  });
  open();
  await openNotes();
  fireEvent.click(await screen.findByRole('button', { name: 'Изменить' }));
  const editor = screen.getByLabelText('Текст заметки');
  const save = screen.getByRole('button', { name: 'Сохранить изменения' });
  fireEvent.change(editor, { target: { value: 'First edit' } });
  fireEvent.click(save);
  expect(mocks.updateNote).toHaveBeenCalledTimes(1);
  fireEvent.change(editor, { target: { value: 'Continued edit' } });
  await act(async () => finish());
  await screen.findByText('First edit');
  expect(editor).toHaveProperty('value', 'Continued edit');
  await act(async () => fireEvent.click(save));
  expect(note.text).toBe('Continued edit');
});

test('can add the next note after deleting the one being edited', async () => {
  const note = {
    id: 'one',
    version: 'v1',
    text: 'Original note',
    fileVersion: null,
    position: null,
  };
  mocks.notes.mockResolvedValueOnce([note]).mockResolvedValue([]);
  mocks.deleteNote.mockResolvedValue({});
  mocks.updateNote.mockRejectedValueOnce({ response: { status: 404 } });
  open();
  await openNotes();
  fireEvent.click(await screen.findByRole('button', { name: 'Изменить' }));
  const input = screen.getByLabelText('Текст заметки');
  expect(input).toHaveProperty('value', note.text);
  fireEvent.click(screen.getByRole('button', { name: 'Удалить' }));
  fireEvent.click(await screen.findByRole('button', { name: 'ОК' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Удалить' })).toBeNull());
  fireEvent.change(input, { target: { value: 'A new note' } });
  fireEvent.click(
    screen.getByRole('button', { name: /^(Сохранить изменения|Добавить личную заметку)$/ }),
  );
  await act(async () => {});
  expect(mocks.updateNote).not.toHaveBeenCalled();
  expect(mocks.addNote).toHaveBeenCalledTimes(1);
});

test('removes a deleted note even when refreshing the list fails', async () => {
  const note = {
    id: 'one',
    version: 'v1',
    text: 'Original note',
    fileVersion: null,
    position: null,
  };
  mocks.notes.mockResolvedValueOnce([note]).mockRejectedValueOnce(new Error('offline'));
  mocks.deleteNote.mockResolvedValueOnce({});
  open();
  await openNotes();
  await screen.findByText('Original note');
  fireEvent.click(screen.getByText('Удалить'));
  fireEvent.click(await screen.findByRole('button', { name: 'ОК' }));
  expect(await screen.findByText('Заметка удалена, но список не удалось обновить.')).toBeTruthy();
  expect(screen.queryByText('Original note')).toBeNull();
  expect(screen.queryByText('Не удалось удалить заметку. Попробуйте ещё раз.')).toBeNull();
});

test.each([false, true])(
  'does not restore deleted notes when an older refresh completes last (new refresh fails: %s)',
  async (failLatest) => {
    const first = {
      id: 'one',
      version: 'v1',
      text: 'First note',
      fileVersion: null,
      position: null,
    };
    const second = {
      id: 'two',
      version: 'v1',
      text: 'Second note',
      fileVersion: null,
      position: null,
    };
    let finishOld!: (notes: (typeof first)[]) => void;
    mocks.notes.mockResolvedValueOnce([first, second]).mockReturnValueOnce(
      new Promise((resolve) => {
        finishOld = resolve;
      }),
    );
    if (failLatest) mocks.notes.mockRejectedValueOnce(new Error('offline'));
    else mocks.notes.mockResolvedValueOnce([]);
    mocks.deleteNote.mockResolvedValue({});
    // The first confirmation stays open until its deliberately delayed refresh finishes.
    const confirm = vi.spyOn(Modal, 'confirm').mockImplementation(({ onOk }) => {
      void onOk?.();

      return { destroy: vi.fn(), update: vi.fn() };
    });
    onTestFinished(() => confirm.mockRestore());
    open();
    await openNotes();
    await screen.findByText('First note');
    fireEvent.click(screen.getAllByText('Удалить')[0]);
    await waitFor(() => expect(screen.queryByText('First note')).toBeNull());
    fireEvent.click(screen.getByText('Удалить'));
    await waitFor(() => expect(screen.queryByText('Second note')).toBeNull());
    expect(mocks.notes).toHaveBeenCalledTimes(3);
    await act(async () => finishOld([second]));
    expect(screen.queryByText('Second note')).toBeNull();
  },
);

test('keeps a note when deleting it fails', async () => {
  const note = {
    id: 'one',
    version: 'v1',
    text: 'Original note',
    fileVersion: null,
    position: null,
  };
  mocks.notes.mockResolvedValueOnce([note]);
  mocks.deleteNote.mockRejectedValueOnce(new Error('offline'));
  open();
  await openNotes();
  await screen.findByText('Original note');
  fireEvent.click(screen.getByText('Удалить'));
  fireEvent.click(await screen.findByRole('button', { name: 'ОК' }));
  expect(await screen.findByText('Не удалось удалить заметку. Попробуйте ещё раз.')).toBeTruthy();
  expect(screen.getByText('Original note')).toBeTruthy();
  expect(mocks.notes).toHaveBeenCalledTimes(1);
});

test('keeps a note and draft when deletion conflicts with a newer version', async () => {
  const original = {
    id: 'one',
    version: 'v1',
    text: 'Original note',
    fileVersion: null,
    position: null,
  };
  const latest = { ...original, version: 'v2', text: 'Changed elsewhere' };
  mocks.notes.mockResolvedValueOnce([original]).mockResolvedValue([latest]);
  mocks.deleteNote.mockRejectedValueOnce({ response: { status: 409 } });
  open();
  await screen.findByText('Original note');
  fireEvent.change(screen.getByLabelText('Текст заметки'), { target: { value: 'Unsaved draft' } });
  fireEvent.click(screen.getByText('Удалить'));
  fireEvent.click(await screen.findByRole('button', { name: 'ОК' }));
  expect(
    await screen.findByText(
      'Заметка изменена в другом месте и не удалена. Обновите заметки перед повторной попыткой.',
    ),
  ).toBeTruthy();
  expect(mocks.deleteNote).toHaveBeenCalledWith('book-id', 'one', 'v1');
  expect(screen.getByText('Original note')).toBeTruthy();
  fireEvent.click(screen.getByText('Обновить заметки после конфликта удаления'));
  expect(await screen.findByText('Changed elsewhere')).toBeTruthy();
  expect(screen.getByLabelText('Текст заметки')).toHaveProperty('value', 'Unsaved draft');
});

test('still saves progress to the server when session storage is unavailable', async () => {
  const storage = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => {
    throw new DOMException('Blocked', 'SecurityError');
  });
  try {
    open();
    fireEvent.click(await screen.findByText('Read page five'));
    await waitFor(
      () =>
        expect(mocks.position).toHaveBeenCalledWith(
          'book-id',
          expect.objectContaining({ version: 'file-v1' }),
          'page:5',
          0.5,
        ),
      { timeout: 2500 },
    );
  } finally {
    storage.mockRestore();
  }
});

test('opens a book and saves when reading or clearing session storage fails', async () => {
  const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => {
    throw new DOMException('Blocked', 'SecurityError');
  });
  const remove = vi.spyOn(Storage.prototype, 'removeItem').mockImplementationOnce(() => {
    throw new DOMException('Blocked', 'SecurityError');
  });
  try {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Пропустить' }));
    fireEvent.click(await screen.findByText('Read page five'));
    await waitFor(() => expect(mocks.position).toHaveBeenCalledTimes(1), { timeout: 2500 });
    await waitFor(() => expect(remove).toHaveBeenCalled());
    expect(screen.queryByText('Saved')).toBeNull();
  } finally {
    read.mockRestore();
    remove.mockRestore();
  }
});

test('does not offer uploads or notes for an unavailable active book', async () => {
  mocks.notes.mockRejectedValueOnce({ response: { status: 404 } });
  open();
  expect(await screen.findByText('Книга недоступна. Вернитесь к своим книгам.')).toBeTruthy();
  expect(screen.queryByText('Добавьте файл книги на странице активных книг.')).toBeNull();
  expect(screen.queryByLabelText('Текст заметки')).toBeNull();
});

test('opens saved notes from the header and closes the panel', async () => {
  open();
  await openNotes();
  expect(
    screen
      .getByRole('banner')
      .contains(screen.getByRole('button', { name: 'Посмотреть личные заметки' })),
  ).toBe(true);
  expect(screen.getByRole('region', { name: 'Личные заметки' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Личные заметки' })).toBeNull());
});

test('clears the chapter selection before leaving the reader', async () => {
  mocks.state.mockResolvedValue({ version: 'v1', fileName: 'book.epub' });
  const { unmount } = open();
  const frame = (await screen.findByTitle('Chapter')) as HTMLIFrameElement;
  const chapter = frame.contentDocument!;
  chapter.body.textContent = 'Selected passage';
  const selection = chapter.getSelection()!;
  selection.selectAllChildren(chapter.body);
  expect(selection.toString()).toBe('Selected passage');
  unmount();
  expect(selection.rangeCount).toBe(0);
});

test('clears the PDF selection when the browser hides the page', async () => {
  open();
  const passage = await screen.findByText('Selectable passage');
  const selection = document.getSelection()!;
  selection.selectAllChildren(passage);
  fireEvent(window, new Event('pagehide'));
  expect(selection.rangeCount).toBe(0);
});

test('saves selected text without opening the notes list', async () => {
  open();
  const passage = await screen.findByText('Selectable passage');
  const selection = {
    rangeCount: 1,
    toString: () => 'Selected passage',
    getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 50, top: 100 }) }),
  };
  const mock = vi.spyOn(window, 'getSelection').mockReturnValue(selection as unknown as Selection);
  fireEvent.mouseUp(passage);
  fireEvent.click(screen.getByLabelText('Действия с выделением'));
  fireEvent.click(screen.getByRole('button', { name: 'Добавить личную заметку' }));
  await waitFor(() =>
    expect(mocks.addNote).toHaveBeenCalledWith('book-id', 'Selected passage', 'file-v1', 'page:2'),
  );
  expect(screen.queryByRole('dialog', { name: 'Личные заметки' })).toBeNull();
  expect(await screen.findByText('Заметка добавлена')).toBeTruthy();
  mock.mockRestore();
});

test('shows desktop instructions independently of the library tour and other accounts', async () => {
  localStorage.removeItem('reader-tour:user');
  localStorage.setItem('library-tour:user', 'seen');
  localStorage.setItem('reader-tour:other', 'seen');
  open();
  expect(await screen.findByText(/Листайте стрелками ← и →/)).toBeTruthy();
  expect(screen.queryByText(/Коснитесь центра экрана/)).toBeNull();
});

test('shows mobile instructions on a narrow screen', async () => {
  const width = window.innerWidth;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  try {
    localStorage.removeItem('reader-tour:user');
    open();
    expect(await screen.findByText(/Коснитесь центра экрана/)).toBeTruthy();
    expect(screen.queryByText(/Листайте стрелками ← и →/)).toBeNull();
  } finally {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  }
});

test('shows a spinner without loading text while the reader loads', () => {
  mocks.state.mockReturnValue(new Promise(() => {}));
  open();
  expect(screen.getByRole('status').querySelector('.ant-spin')).toBeTruthy();
  expect(screen.queryByText('Загрузка…')).toBeNull();
});

test('prefills a public quote with selected text', async () => {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  open();
  const passage = await screen.findByText('Selectable passage');
  const selection = {
    rangeCount: 1,
    toString: () => 'A public passage',
    getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 50, top: 100 }) }),
    removeAllRanges: vi.fn(),
  };
  const mock = vi.spyOn(window, 'getSelection').mockReturnValue(selection as unknown as Selection);
  fireEvent.mouseUp(passage);
  fireEvent.click(screen.getByLabelText('Действия с выделением'));
  fireEvent.click(screen.getByRole('button', { name: 'Опубликовать цитату' }));
  expect(selection.removeAllRanges).toHaveBeenCalledTimes(1);
  expect(await screen.findByLabelText('Цитата')).toHaveProperty('value', 'A public passage');
  expect(screen.getByLabelText('Цитата')).toHaveProperty('readOnly', true);
  expect(document.querySelector('input[type=file]')).toBeNull();
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Опубликовать' }));
  expect(screen.getByLabelText('Цитата')).toHaveProperty('value', 'A public passage');
  expect(screen.getByText('Эта цитата будет видна другим пользователям.')).toBeTruthy();
  mock.mockRestore();
});
test('does not offer an empty quote form in private notes', async () => {
  open();
  await openNotes();
  expect(screen.queryByRole('button', { name: 'Опубликовать цитату' })).toBeNull();
  expect(screen.getByLabelText('Текст заметки')).toHaveProperty('readOnly', false);
});
test('does not show routine progress statuses while saving', async () => {
  let finish!: (value: { positionVersion: string }) => void;
  mocks.position.mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  open();
  fireEvent.click(await screen.findByText('Read page five'));
  expect(screen.queryByText('Waiting to save…')).toBeNull();
  await waitFor(() => expect(mocks.position).toHaveBeenCalledTimes(1), { timeout: 2500 });
  expect(screen.queryByText('Saving…')).toBeNull();
  finish({ positionVersion: 'next' });
  await waitFor(() => expect(sessionStorage.getItem('reader-position:book-id')).toBeNull());
  expect(screen.queryByText('Saved')).toBeNull();
});

test('keeps private notes accessible without a book file', async () => {
  mocks.state.mockResolvedValue(null);
  open();
  await screen.findByText('Добавьте файл книги на странице активных книг.');
  expect(screen.getByRole('region', { name: 'Личные заметки' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  fireEvent.click(screen.getByRole('button', { name: 'Посмотреть личные заметки' }));
  expect(screen.getByRole('region', { name: 'Личные заметки' })).toBeTruthy();
});

test.each(['page', 'outside'])('dismisses the selection actions on %s', async (action) => {
  open();
  const passage = await screen.findByText('Selectable passage');
  const selection = {
    rangeCount: 1,
    toString: () => 'Selected passage',
    getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 50, top: 100 }) }),
  };
  const mock = vi.spyOn(window, 'getSelection').mockReturnValue(selection as unknown as Selection);
  fireEvent.mouseUp(passage);
  expect(screen.getByRole('button', { name: 'Действия с выделением' })).toBeTruthy();
  if (action === 'page') fireEvent.click(screen.getByText('Read page five'));
  else fireEvent.pointerDown(screen.getByText('← Мои книги'));
  expect(screen.queryByRole('button', { name: 'Действия с выделением' })).toBeNull();
  mock.mockRestore();
});

test('keeps selection actions open when pressing the menu', async () => {
  open();
  const passage = await screen.findByText('Selectable passage');
  const selection = {
    rangeCount: 1,
    toString: () => 'Text',
    getRangeAt: () => ({ getBoundingClientRect: () => ({ left: 50, top: 100 }) }),
  };
  const mock = vi.spyOn(window, 'getSelection').mockReturnValue(selection as unknown as Selection);
  fireEvent.mouseUp(passage);
  const button = screen.getByRole('button', { name: 'Действия с выделением' });
  fireEvent.pointerDown(button);
  fireEvent.click(button);
  expect(screen.getByRole('button', { name: 'Добавить личную заметку' })).toBeTruthy();
  mock.mockRestore();
});

test('restores the percentage for a migrated EPUB even when its position has not changed', async () => {
  mocks.state.mockResolvedValue({
    version: 'epub-v1',
    fileName: 'book.epub',
    position: 'epub:1:3',
    positionVersion: 'position-v1',
    progressRestorePending: true,
  });
  open();
  fireEvent.click(await screen.findByText('Read EPUB passage'));
  await waitFor(
    () =>
      expect(mocks.position).toHaveBeenCalledWith(
        'book-id',
        expect.objectContaining({ progressRestorePending: true }),
        'epub:1:3',
        0.4,
      ),
    { timeout: 2500 },
  );
});

test('keeps the notes icon visible when the mobile label is hidden', async () => {
  open();
  const button = await screen.findByRole('button', { name: 'Посмотреть личные заметки' });
  const icon = button.querySelector('.ant-btn-icon')!;
  const label = screen.getByText('Посмотреть личные заметки');
  const css = postcss.parse(readFileSync('src/components/reader/reader.css', 'utf8'));
  const hiddenSelectors: string[] = [];
  css.walkAtRules('media', (media) => {
    if (!media.params.includes('(max-width: 700px)')) return;
    media.walkRules((rule) => {
      if (
        rule.nodes.some(
          (node) => node.type === 'decl' && node.prop === 'display' && node.value === 'none',
        )
      )
        hiddenSelectors.push(rule.selector);
    });
  });
  expect(hiddenSelectors.some((selector) => label.matches(selector))).toBe(true);
  expect(hiddenSelectors.some((selector) => icon.matches(selector))).toBe(false);
});
