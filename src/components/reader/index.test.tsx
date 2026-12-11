// @vitest-environment jsdom
import React from 'react';
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { Modal } from 'antd';
import { render, screen, waitFor, fireEvent, cleanup, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  state: vi.fn(),
  file: vi.fn(),
  notes: vi.fn(),
  upload: vi.fn(),
  deleteFile: vi.fn(),
  position: vi.fn(),
  addNote: vi.fn(),
  updateNote: vi.fn(),
  deleteNote: vi.fn(),
}));
vi.mock('./api', () => ({ readerApi: mocks }));
vi.mock('./EpubJsViewer', () => ({
  default: ({ onLocation }: { onLocation: (p: string, f: number) => void }) => (
    <button onClick={() => onLocation('epub:1:3', 0.4)}>Read EPUB passage</button>
  ),
}));
vi.mock('./PdfViewer', () => ({
  default: function MockPdfViewer({ onPage }: { onPage: (p: number, t: number) => void }) {
    const [scroll, setScroll] = React.useState(false);

    return (
      <>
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
        <div className="reader-pdf-pages">Selectable passage</div>
        <button onClick={() => onPage(5, 10)}>Read page five</button>
        <button onClick={() => onPage(2, 10)}>Return to page two</button>
      </>
    );
  },
}));
import Reader from './index';

afterEach(() => {
  Modal.destroyAll();
  cleanup();
});
beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  localStorage.clear();
  mocks.state.mockResolvedValue({
    version: 'file-v1',
    fileName: 'book.pdf',
    position: 'page:2',
    positionVersion: 'position-v1',
  });
  mocks.file.mockResolvedValue(new ArrayBuffer(1));
  mocks.notes.mockResolvedValue([]);
  mocks.position.mockResolvedValue({ positionVersion: 'position-v2' });
  mocks.addNote.mockResolvedValue({});
  mocks.deleteFile.mockResolvedValue({});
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

test('opens the book if notes fail, and retries notes without losing a draft', async () => {
  const note = { id: 'one', version: 'v1', text: 'Saved note', fileVersion: null, position: null };
  mocks.notes.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([note]);
  open();
  expect(await screen.findByText('Read page five')).toBeTruthy();
  await openNotes();
  expect(screen.getByText('Could not load private notes.')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Note text'), { target: { value: 'Draft' } });
  fireEvent.click(screen.getByText('Retry loading notes'));
  expect(await screen.findByText('Saved note')).toBeTruthy();
  expect(screen.queryByText('Could not load private notes.')).toBeNull();
  expect(screen.getByLabelText('Note text')).toHaveProperty('value', 'Draft');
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
    expect(screen.queryByRole('button', { name: 'View private notes' })).toBeNull();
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
  fireEvent.change(screen.getByLabelText('Note text'), { target: { value: 'Draft' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add private note' }));
  await waitFor(() => expect(mocks.notes).toHaveBeenCalledTimes(2));
  await act(async () => reject({ response: { status: 404 } }));
  expect(screen.getByText('Read page five')).toBeTruthy();
});

test('does not offer upload for an unverified book when both notes and file state are unavailable', async () => {
  mocks.notes.mockRejectedValueOnce(new Error('offline'));
  mocks.state.mockResolvedValueOnce(null);
  open();
  expect(await screen.findByText('Could not load the reader.')).toBeTruthy();
  expect(screen.queryByText('Add a book file on the active books page.')).toBeNull();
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

test('recovers a position after its tab closes while offline', async () => {
  mocks.position.mockRejectedValue(new Error('offline'));
  const reader = open();
  fireEvent.click(await screen.findByText('Read page five'));
  reader.unmount();
  sessionStorage.clear();
  open();
  expect(await screen.findByText('Use unsaved position')).toBeTruthy();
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
  fireEvent.click(await screen.findByRole('button', { name: 'View private notes' }));
}

test('shows private notes without a link to a book position', async () => {
  localStorage.setItem('reader-navigation-help', 'seen');
  mocks.notes.mockResolvedValue([
    { id: 'note', text: 'My note', fileVersion: 'file-v1', position: 'page:2' },
  ]);
  open();
  await openNotes();
  expect(await screen.findByRole('dialog', { name: 'Private notes' })).toBeTruthy();
  expect(screen.getByText('My note').closest('.ant-card')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Go to position' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();
});

test('explains controls once and supports keyboard, wheel and hidden panels', async () => {
  localStorage.removeItem('reader-navigation-help');
  open();
  fireEvent.click(await screen.findByRole('button', { name: 'Start reading' }));
  expect(localStorage.getItem('reader-navigation-help')).toBe('seen');
  fireEvent.keyDown(document, { key: 'ArrowRight' });
  expect(sessionStorage.getItem('reader-position:book-id')).toContain('page:3');
  fireEvent.wheel(document, { deltaY: -100 });
  expect(sessionStorage.getItem('reader-position:book-id')).toContain('page:1');
  fireEvent.click(screen.getByLabelText('Hide panels (Ctrl to show)'));
  expect(document.querySelector('.reader-panels-hidden')).toBeTruthy();
  fireEvent.keyDown(document, { key: 'Control' });
  expect(document.querySelector('.reader-panels-hidden')).toBeNull();
});

test('taps anywhere toggle controls without turning a page, while swipes navigate', async () => {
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
  gesture(700, 100);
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
  fireEvent.keyDown(screen.getByLabelText('Note text'), { key: 'ArrowRight' });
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
  expect(mocks.file).toHaveBeenCalledWith('book-id', 'file-v1');
  expect(sessionStorage.getItem('reader-position:book-id')).toBeNull();
});

test('keeps a note in the form when saving fails', async () => {
  mocks.addNote.mockRejectedValue(new Error('network'));
  open();
  await openNotes();
  const input = await screen.findByLabelText('Note text');
  fireEvent.change(input, { target: { value: 'A private thought' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add private note' }));
  expect(await screen.findByText('Note not saved. Your text is still available.')).toBeTruthy();
  expect(input).toHaveProperty('value', 'A private thought');
});

test('returning to the saved page before debounce does not record skipped pages', async () => {
  open();
  fireEvent.click(await screen.findByText('Read page five'));
  fireEvent.click(screen.getByText('Return to page two'));
  await new Promise((resolve) => setTimeout(resolve, 1000));
  expect(mocks.position).not.toHaveBeenCalled();
});
test('recovers an unsaved position only after the user chooses it', async () => {
  sessionStorage.setItem(
    'reader-position:book-id',
    JSON.stringify({ position: 'page:7', fraction: 0.7, fileVersion: 'file-v1' }),
  );
  open();
  expect(await screen.findByText('Use unsaved position')).toBeTruthy();
  expect(mocks.position).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Use unsaved position'));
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
  mocks.position.mockRejectedValue({ response: { status: 409 } });
  open();
  fireEvent.click(await screen.findByText('Read page five'));
  expect(await screen.findByText('Use unsaved position', {}, { timeout: 2500 })).toBeTruthy();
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
  fireEvent.change(screen.getByLabelText('Note text'), {
    target: { value: 'private passage note' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Add private note' }));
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
  expect(await screen.findByText('Position not saved. Retry.', {}, { timeout: 2500 })).toBeTruthy();
  fireEvent(window, new Event('online'));
  await waitFor(() => expect(mocks.position).toHaveBeenCalledTimes(2));
});

test('shows the upload prompt and existing private notes when no file is attached', async () => {
  mocks.state.mockResolvedValue(null);
  mocks.notes.mockResolvedValue([
    { id: 'note', text: 'Kept after removal', fileVersion: null, position: null },
  ]);
  open();
  expect(await screen.findByText('Add a book file on the active books page.')).toBeTruthy();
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
  const input = await screen.findByLabelText('Note text');
  fireEvent.change(input, { target: { value: 'First version' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add private note' }));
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
  const input = await screen.findByLabelText('Note text');
  fireEvent.change(input, { target: { value: 'A private note' } });
  const button = screen.getByRole('button', { name: 'Add private note' });
  fireEvent.click(button);
  fireEvent.click(button);
  expect(mocks.addNote).toHaveBeenCalledTimes(1);
  complete();
  await waitFor(() => expect(button).toHaveProperty('disabled', true));
});

test('does not offer file replacement or deletion after opening a book', async () => {
  open();
  await screen.findByText('Read page five');
  expect(screen.queryByText('Book file')).toBeNull();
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
  expect(screen.getByText('Add a book file on the active books page.')).toBeTruthy();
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
  fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[0]);
  fireEvent.change(screen.getByLabelText('Note text'), { target: { value: 'Edited first' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Edit' })[1]);
  complete();
  await waitFor(() => expect(mocks.notes).toHaveBeenCalledTimes(2));
  expect(screen.getByLabelText('Note text')).toHaveProperty('value', 'Second note');
  expect(screen.getByText('Cancel editing')).toBeTruthy();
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
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByLabelText('Note text'), { target: { value: 'My draft' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Reload notes' }));
  await screen.findByText('Changed elsewhere');
  expect(screen.getByLabelText('Note text')).toHaveProperty('value', 'My draft');
  expect(mocks.updateNote).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByText('Save changes'));
  await waitFor(() => expect(mocks.updateNote).toHaveBeenCalledTimes(2));
  expect(mocks.updateNote.mock.calls[1][1]).toMatchObject({ id: 'one', version: 'v2' });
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
  fireEvent.click(screen.getByText('Delete'));
  fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
  expect(
    await screen.findByText('Note deleted, but the list could not be refreshed.'),
  ).toBeTruthy();
  expect(screen.queryByText('Original note')).toBeNull();
  expect(screen.queryByText('Could not delete the note. Try again.')).toBeNull();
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
    open();
    await openNotes();
    await screen.findByText('First note');
    fireEvent.click(screen.getAllByText('Delete')[0]);
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
    await waitFor(() => expect(screen.queryByText('First note')).toBeNull());
    fireEvent.click(screen.getByText('Delete'));
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
    await waitFor(() => expect(screen.queryByText('Second note')).toBeNull());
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
  fireEvent.click(screen.getByText('Delete'));
  fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
  expect(await screen.findByText('Could not delete the note. Try again.')).toBeTruthy();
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
  fireEvent.change(screen.getByLabelText('Note text'), { target: { value: 'Unsaved draft' } });
  fireEvent.click(screen.getByText('Delete'));
  fireEvent.click(await screen.findByRole('button', { name: 'OK' }));
  expect(
    await screen.findByText(
      'This note changed elsewhere and was not deleted. Reload notes before trying again.',
    ),
  ).toBeTruthy();
  expect(mocks.deleteNote).toHaveBeenCalledWith('book-id', 'one', 'v1');
  expect(screen.getByText('Original note')).toBeTruthy();
  fireEvent.click(screen.getByText('Reload notes after deletion conflict'));
  expect(await screen.findByText('Changed elsewhere')).toBeTruthy();
  expect(screen.getByLabelText('Note text')).toHaveProperty('value', 'Unsaved draft');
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
  expect(
    await screen.findByText('This book is unavailable. Return to your active books.'),
  ).toBeTruthy();
  expect(screen.queryByText('Add a book file on the active books page.')).toBeNull();
  expect(screen.queryByLabelText('Note text')).toBeNull();
});

test('opens saved notes from the header and closes the panel', async () => {
  open();
  await openNotes();
  expect(
    screen.getByRole('banner').contains(screen.getByRole('button', { name: 'View private notes' })),
  ).toBe(true);
  expect(screen.getByRole('region', { name: 'Private notes' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Private notes' })).toBeNull());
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
  fireEvent.click(screen.getByLabelText('Selection actions'));
  fireEvent.click(screen.getByRole('button', { name: 'Add private note' }));
  await waitFor(() =>
    expect(mocks.addNote).toHaveBeenCalledWith('book-id', 'Selected passage', 'file-v1', 'page:2'),
  );
  expect(screen.queryByRole('dialog', { name: 'Private notes' })).toBeNull();
  expect(await screen.findByText('Book note has been successfully added')).toBeTruthy();
  mock.mockRestore();
});

test('shows device-specific reader instructions', async () => {
  localStorage.removeItem('reader-navigation-help');
  open();
  expect(await screen.findByText('Use ← and → or the mouse wheel to turn pages.')).toBeTruthy();
  expect(screen.queryByText(/Tap the text to show or hide controls/)).toBeNull();
});

test('shows mobile instructions on a narrow screen', async () => {
  const width = window.innerWidth;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
  try {
    open();
    expect(await screen.findByText(/Tap the text to show or hide controls/)).toBeTruthy();
    expect(screen.queryByText('Use ← and → or the mouse wheel to turn pages.')).toBeNull();
  } finally {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  }
});

test('shows a spinner without loading text while the reader loads', () => {
  mocks.state.mockReturnValue(new Promise(() => {}));
  open();
  expect(screen.getByRole('status').querySelector('.ant-spin')).toBeTruthy();
  expect(screen.queryByText('Loading…')).toBeNull();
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
  };
  const mock = vi.spyOn(window, 'getSelection').mockReturnValue(selection as unknown as Selection);
  fireEvent.mouseUp(passage);
  fireEvent.click(screen.getByLabelText('Selection actions'));
  fireEvent.click(screen.getByRole('button', { name: 'Publish a quote' }));
  expect(await screen.findByLabelText('Quote')).toHaveProperty('value', 'A public passage');
  expect(screen.getByLabelText('Quote')).toHaveProperty('readOnly', true);
  expect(document.querySelector('input[type=file]')).toBeNull();
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Publish' }));
  expect(screen.getByLabelText('Quote')).toHaveProperty('value', 'A public passage');
  expect(screen.getByText('This quote will be visible to other users.')).toBeTruthy();
  mock.mockRestore();
});
test('does not offer an empty quote form in private notes', async () => {
  open();
  await openNotes();
  expect(screen.queryByRole('button', { name: 'Publish a quote' })).toBeNull();
  expect(screen.getByLabelText('Note text')).toHaveProperty('readOnly', false);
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
  await screen.findByText('Add a book file on the active books page.');
  expect(screen.getByRole('region', { name: 'Private notes' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  fireEvent.click(screen.getByRole('button', { name: 'View private notes' }));
  expect(screen.getByRole('region', { name: 'Private notes' })).toBeTruthy();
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
  expect(screen.getByRole('button', { name: 'Selection actions' })).toBeTruthy();
  if (action === 'page') fireEvent.click(screen.getByText('Read page five'));
  else fireEvent.pointerDown(screen.getByText('← Active books'));
  expect(screen.queryByRole('button', { name: 'Selection actions' })).toBeNull();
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
  const button = screen.getByRole('button', { name: 'Selection actions' });
  fireEvent.pointerDown(button);
  fireEvent.click(button);
  expect(screen.getByRole('button', { name: 'Add private note' })).toBeTruthy();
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
  const button = await screen.findByRole('button', { name: 'View private notes' });
  const icon = button.querySelector('.ant-btn-icon')!;
  const label = screen.getByText('View private notes');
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
