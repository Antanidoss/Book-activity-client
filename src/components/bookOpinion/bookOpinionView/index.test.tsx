// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock('@apollo/client', () => ({ useLazyQuery: () => [mocks.query] }));
vi.mock('query', () => ({ GET_BOOK_OPINION_BY_USER_ID: {} }));
vi.mock('store', () => ({ userSelectors: { userId: () => 'user' }, useAppSelector: () => 'user' }));
vi.mock('commonComponents', () => ({ CustomSpin: () => <span>Loading review</span> }));
import BookOpinionView from './index';

Object.defineProperty(window, 'matchMedia', { writable: true, value: () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }) });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('shows an error when the review cannot be loaded', async () => {
  mocks.query.mockResolvedValue({ error: new Error('unavailable') });
  render(<BookOpinionView bookId="book" trigger={<button>View review</button>} />);
  fireEvent.click(screen.getByRole('button', { name: 'View review' }));
  expect(await screen.findByText('Could not load review.')).toBeTruthy();
  expect(screen.queryByText('Loading review')).toBeNull();
});

it('retries after closing and reopening the review', async () => {
  mocks.query.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: { bookOpinions: { items: [{ description: 'A thoughtful book', grade: 4, likesCount: 1, dislikesCount: 0 }] } } });
  render(<BookOpinionView bookId="book" trigger={<button>View review</button>} />);
  fireEvent.click(screen.getByRole('button', { name: 'View review' }));
  expect(await screen.findByText('Could not load review.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  fireEvent.click(screen.getByRole('button', { name: 'View review' }));
  expect(await screen.findByDisplayValue('A thoughtful book')).toBeTruthy();
});

it('ignores a late response from a previous opening', async () => {
  let resolveOld!: (value: unknown) => void;
  mocks.query.mockReturnValueOnce(new Promise(resolve => { resolveOld = resolve; }))
    .mockResolvedValueOnce({ data: { bookOpinions: { items: [{ description: 'New review', grade: 4, likesCount: 0, dislikesCount: 0 }] } } });
  render(<BookOpinionView bookId="book" trigger={<button>View review</button>} />);
  fireEvent.click(screen.getByRole('button', { name: 'View review' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  fireEvent.click(screen.getByRole('button', { name: 'View review' }));
  expect(await screen.findByDisplayValue('New review')).toBeTruthy();
  await act(async () => resolveOld({ data: { bookOpinions: { items: [{ description: 'Old review', grade: 1, likesCount: 0, dislikesCount: 0 }] } } }));
  expect(screen.queryByDisplayValue('Old review')).toBeNull();
  expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('New review');
});
