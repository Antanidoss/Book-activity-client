// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({ add: vi.fn(), remove: vi.fn(), refetch: vi.fn(), query: vi.fn() }));
vi.mock('@apollo/client', () => ({ gql: () => ({}), useQuery: (...args: unknown[]) => mocks.query(...args) }));
vi.mock('store', () => ({ userSelectors: { isAuthenticated: 'auth' }, useAppSelector: () => true }));
vi.mock('api', () => ({ bookNoteApi: { addLike: mocks.add, removeLike: mocks.remove }, isBadStatusCode: (status: number) => status >= 400 }));
vi.mock('app/language', () => ({ translate: (text: string) => text, useLanguage: () => {} }));
vi.mock('antd', () => {
  const List = Object.assign(({ dataSource, renderItem }: any) => <div>{dataSource.map(renderItem)}</div>, { Item: ({ children }: any) => <div>{children}</div> });
  return { Button: ({ children, onClick, ...props }: any) => <button onClick={onClick} {...props}>{children}</button>, List, Pagination: ({ onChange }: any) => <button onClick={() => onChange(2)}>Next page</button>, Typography: { Title: ({ children }: any) => <h2>{children}</h2> } };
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
