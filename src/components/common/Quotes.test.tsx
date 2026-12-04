// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({ add: vi.fn(), remove: vi.fn(), refetch: vi.fn(), query: vi.fn(), deleteQuote: vi.fn(), userId: 'u1' }));
vi.mock('@apollo/client', () => ({ gql: () => ({}), useQuery: (...args: unknown[]) => mocks.query(...args) }));
vi.mock('store', () => ({ userSelectors: { isAuthenticated: 'auth', userId: 'id' }, useAppSelector: (selector: string) => selector === 'auth' ? true : mocks.userId }));
vi.mock('api', () => ({ bookNoteApi: { addLike: mocks.add, removeLike: mocks.remove, deleteQuote: mocks.deleteQuote }, isBadStatusCode: (status: number) => status >= 400 }));
vi.mock('app/language', () => ({ translate: (text: string) => text, useLanguage: () => {} }));
vi.mock('antd', () => {
  const List = Object.assign(({ dataSource, renderItem }: any) => <div>{dataSource.map(renderItem)}</div>, { Item: ({ children }: any) => <div>{children}</div> });
  return { Modal: { confirm: (options: any) => options.onOk() }, Button: ({ children, onClick, ...props }: any) => <button onClick={onClick} {...props}>{children}</button>, List, Pagination: ({ onChange }: any) => <button onClick={() => onChange(2)}>Next page</button>, Typography: { Title: ({ children }: any) => <h2>{children}</h2> } };
});
import Quotes from './Quotes';
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('likes a quote and loads ten quotes per page', async () => {
  mocks.query.mockReturnValue({ data: { quotes: { totalCount: 11, items: [{ id: 'q1', note: 'Passage', userId: 'u1', userName: 'Reader', bookId: 'b1', bookTitle: 'Book', hasLike: false, likesCount: 0 }] } }, refetch: mocks.refetch });
  mocks.add.mockResolvedValue({ status: 200 });
  render(<MemoryRouter><Quotes bookId="b1" /></MemoryRouter>);
  expect(screen.getByText('Passage')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Like' }));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledWith('q1'));
  await waitFor(() => expect(mocks.refetch).toHaveBeenCalled());
  fireEvent.click(screen.getByText('Next page'));
  expect(mocks.query.mock.lastCall?.[1].variables).toMatchObject({ bookId: 'b1', skip: 10, take: 10 });
});

it('allows only the owner to delete a quote and reloads the list', async () => {
  mocks.query.mockReturnValue({ data: { quotes: { totalCount: 1, items: [{ id: 'q1', note: 'Passage', userId: 'u1', userName: 'Reader', bookId: 'b1', bookTitle: 'Book', hasLike: false, likesCount: 0 }] } }, refetch: mocks.refetch });
  mocks.deleteQuote.mockResolvedValue({ status: 200, data: { success: true } });
  const view = render(<MemoryRouter><Quotes userId="u1" /></MemoryRouter>);
  expect(screen.getByRole('button', { name: 'Like' }).style.marginInlineEnd).toBe('8px');
  fireEvent.click(screen.getByRole('button', { name: 'Delete quote' }));
  await waitFor(() => expect(mocks.deleteQuote).toHaveBeenCalledWith('q1'));
  await waitFor(() => expect(mocks.refetch).toHaveBeenCalled());
  mocks.userId = 'other';
  view.rerender(<MemoryRouter><Quotes userId="u1" /></MemoryRouter>);
  expect(screen.queryByRole('button', { name: 'Delete quote' })).toBeNull();
  mocks.userId = 'u1';
});

it('keeps the list unchanged when deletion fails', async () => {
  mocks.query.mockReturnValue({ data: { quotes: { totalCount: 1, items: [{ id: 'q1', note: 'Passage', userId: 'u1', userName: 'Reader', bookId: 'b1', bookTitle: 'Book', hasLike: false, likesCount: 0 }] } }, refetch: mocks.refetch });
  mocks.deleteQuote.mockRejectedValue(new Error('failed'));
  render(<MemoryRouter><Quotes userId="u1" /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Delete quote' }));
  await waitFor(() => expect(mocks.deleteQuote).toHaveBeenCalled());
  expect(mocks.refetch).not.toHaveBeenCalled();
  expect(screen.getByText('Passage')).toBeTruthy();
});

it('offers the reader link only to the quote owner when a location exists', () => {
  mocks.query.mockReturnValue({ data: { quotes: { totalCount: 1, items: [{ id: 'q1', note: 'Passage', userId: 'u1', bookId: 'b1', bookTitle: 'Book', activeBookId: 'active', quoteFileVersion: 'v1', quoteLocation: 'pdf:4:2:8' }] } }, refetch: mocks.refetch });
  const view = render(<MemoryRouter><Quotes userId="u1" /></MemoryRouter>);
  expect(screen.getByRole('link', { name: 'Open quote in reader' }).getAttribute('href')).toContain('/reader/active?quoteFileVersion=v1&quoteLocation=pdf%3A4%3A2%3A8');
  mocks.userId = 'other';
  view.rerender(<MemoryRouter><Quotes userId="u1" /></MemoryRouter>);
  expect(screen.queryByRole('link', { name: 'Open quote in reader' })).toBeNull();
  mocks.userId = 'u1';
});
