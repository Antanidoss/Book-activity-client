// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
vi.mock('./addBookNote', () => ({ default: () => null }));
vi.mock('./BookNotes', () => ({ default: () => null }));
vi.mock('../../../bookOpinion/addBookOpinion', () => ({ default: () => null }));
vi.mock('../../../bookOpinion/bookOpinionView', () => ({ default: () => null }));
import ActiveBookForList from './index';
afterEach(cleanup);
test('shows percentage without page controls for an EPUB with no page count', () => {
  const book = { id: 'id', totalNumberPages: null, numberPagesRead: 0, readingFraction: .35, book: { id: 'b', title: 'An EPUB', imageDataBase64: '', averageRating: 0, hasOpinion: false, bookOpinionCount: 0 } };
  render(<MemoryRouter><ActiveBookForList activeBook={book} onRemoveActiveBook={() => {}} /></MemoryRouter>);
  expect(screen.getAllByText('35%')).toHaveLength(1);
  expect(screen.queryByText('35% read')).toBeNull();
  expect(screen.queryByText('Update progress')).toBeNull();
  expect(screen.queryByText(/pages read/)).toBeNull();
});
