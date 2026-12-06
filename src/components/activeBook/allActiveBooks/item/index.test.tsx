// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({ state: vi.fn(), upload: vi.fn(), notes: vi.fn() }));
vi.mock('components/reader/api', () => ({ readerApi: mocks }));
beforeEach(() => {
  mocks.state.mockReset().mockResolvedValue(null);
  mocks.upload.mockReset().mockResolvedValue({});
  mocks.notes.mockReset().mockResolvedValue([]);
});
vi.mock('./addBookNote', () => ({ default: () => null }));
vi.mock('./BookNotes', () => ({ default: () => <button>View public posts</button> }));
vi.mock('../../../bookOpinion/addBookOpinion', () => ({ default: () => null }));
vi.mock('../../../bookOpinion/bookOpinionView', () => ({ default: () => null }));
import ActiveBookForList from './index';

afterEach(cleanup);
test('shows percentage without page controls for an EPUB with no page count', () => {
  const book = {
    id: 'id',
    totalNumberPages: null,
    numberPagesRead: 0,
    readingFraction: 0.35,
    book: {
      id: 'b',
      title: 'An EPUB',
      imageDataBase64: '',
      averageRating: 0,
      hasOpinion: false,
      bookOpinionCount: 0,
    },
  };
  render(
    <MemoryRouter>
      <ActiveBookForList activeBook={book} onRemoveActiveBook={() => {}} />
    </MemoryRouter>,
  );
  expect(screen.getAllByText('35%')).toHaveLength(1);
  expect(screen.queryByText('35% read')).toBeNull();
  expect(screen.queryByText('Update progress')).toBeNull();
  expect(screen.queryByText(/pages read/)).toBeNull();
});

const book = {
  id: 'id',
  totalNumberPages: null,
  numberPagesRead: 0,
  readingFraction: 0.35,
  book: {
    id: 'b',
    title: 'Book',
    imageDataBase64: '',
    averageRating: 0,
    hasOpinion: false,
    bookOpinionCount: 0,
  },
};
const show = () =>
  render(
    <MemoryRouter>
      <ActiveBookForList activeBook={book} onRemoveActiveBook={() => {}} />
    </MemoryRouter>,
  );

test('offers private notes from the book actions even without a file', async () => {
  mocks.notes.mockResolvedValue([{ id: 'note', text: 'My private note' }]);
  show();
  await screen.findByRole('button', { name: 'Add book file' });
  fireEvent.click(screen.getByRole('button', { name: 'More book actions' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'View private notes' }));
  expect(await screen.findByText('My private note')).toBeTruthy();
  expect(mocks.notes).toHaveBeenCalledWith('id');
});

test('shows a retry when private notes cannot be loaded', async () => {
  mocks.notes.mockRejectedValueOnce(new Error('failed')).mockResolvedValueOnce([]);
  show();
  fireEvent.click(screen.getByRole('button', { name: 'More book actions' }));
  fireEvent.click(await screen.findByRole('menuitem', { name: 'View private notes' }));
  expect(await screen.findByRole('alert')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('No private notes yet')).toBeTruthy();
});

test('keeps the same spacing before public posts with and without a file', async () => {
  const { unmount } = show();
  const fileButton = await screen.findByRole('button', { name: 'Add book file' });
  const postsButton = screen.getByRole('button', { name: 'View public posts' });
  const fileItem = fileButton.closest('.ant-space-item')!;
  const postsItem = postsButton.closest('.ant-space-item')!;
  const distance =
    Array.from(fileItem.parentElement!.children).indexOf(postsItem) -
    Array.from(fileItem.parentElement!.children).indexOf(fileItem);
  unmount();
  mocks.state.mockResolvedValue({ version: 'v1' });
  show();
  const readerItem = (await screen.findByRole('button', { name: 'Open reader' })).closest(
    '.ant-space-item',
  )!;
  const readerPostsItem = screen
    .getByRole('button', { name: 'View public posts' })
    .closest('.ant-space-item')!;
  expect(
    Array.from(readerItem.parentElement!.children).indexOf(readerPostsItem) -
      Array.from(readerItem.parentElement!.children).indexOf(readerItem),
  ).toBe(distance);
});

test('uploads a file from the active book and then opens the reader', async () => {
  show();
  await screen.findByRole('button', { name: 'Add book file' });
  expect(screen.queryByText('Open reader')).toBeNull();
  const file = new File(['pdf'], 'book.pdf', { type: 'application/pdf' });
  fireEvent.change(screen.getByLabelText('Add book file', { selector: 'input' }), {
    target: { files: [file] },
  });
  await waitFor(() => expect(mocks.upload).toHaveBeenCalledWith('id', file));
  expect((await screen.findByText('Open reader')).closest('a')?.getAttribute('href')).toBe(
    '/reader/id',
  );
});

test('rejects invalid files and reports upload failures', async () => {
  mocks.upload.mockRejectedValueOnce(new Error('failed'));
  show();
  await screen.findByRole('button', { name: 'Add book file' });
  const input = screen.getByLabelText('Add book file', { selector: 'input' });
  fireEvent.change(input, { target: { files: [new File(['x'], 'book.txt')] } });
  expect(screen.getByRole('alert').textContent).toContain('Choose a PDF or EPUB');
  expect(mocks.upload).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { files: [new File(['x'], 'book.epub')] } });
  expect((await screen.findByRole('alert')).textContent).toContain('Upload failed');
  expect(screen.getByText('Add book file')).toBeTruthy();
});

test('opens the reader when a file is already attached', async () => {
  mocks.state.mockResolvedValue({ version: 'v1' });
  show();
  expect(await screen.findByText('Open reader')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Add book file' })).toBeNull();
});
