// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ search: vi.fn(), save: vi.fn(), error: vi.fn() }));
vi.mock('@apollo/client', () => ({ useLazyQuery: () => [mocks.search] }));
vi.mock('query', () => ({ GET_CATEGORIES_BY_TITLE: 'categories' }));
vi.mock('api', () => ({ userApi: { updateFavoriteCategories: mocks.save }, isBadStatusCode: (status: number) => status >= 400 }));
vi.mock('antd', () => ({
  Button: ({ children, onClick, icon, ...props }: any) => <button onClick={onClick} aria-label={props['aria-label']} disabled={props.disabled}>{icon}{children}</button>,
  Space: ({ children }: any) => <div>{children}</div>,
  Tag: ({ children }: any) => <span>{children}</span>,
  Select: ({ onChange, maxCount }: any) => <button onClick={() => onChange([{ value: '2', label: 'Fantasy' }])}>Select, max {maxCount}</button>,
  message: { error: mocks.error },
}));
import FavoriteCategories from './FavoriteCategories';

afterEach(() => { cleanup(); vi.resetAllMocks(); });

it('shows public categories without editing controls', () => {
  render(<FavoriteCategories categories={[{ id: '1', title: 'History' }]} isOwner={false} onChange={vi.fn()} />);
  expect(screen.getByText('History')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /favorite categories/i })).toBeNull();
});

it('saves a selection and retains it on failure', async () => {
  const onChange = vi.fn();
  mocks.search.mockResolvedValue({ data: { categories: { items: [] } } });
  mocks.save.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ status: 204 });
  render(<FavoriteCategories categories={[]} isOwner onChange={onChange} />);
  fireEvent.click(screen.getByRole('button', { name: 'Add favorite categories' }));
  fireEvent.click(screen.getByText('Select, max 3'));
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(mocks.error).toHaveBeenCalled());
  expect(onChange).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('Save'));
  await waitFor(() => expect(onChange).toHaveBeenCalledWith([{ id: '2', title: 'Fantasy' }]));
  expect(mocks.save).toHaveBeenLastCalledWith(['2']);
});

it('offers to edit existing categories for their owner', () => {
  render(<FavoriteCategories categories={[{ id: '1', title: 'History' }]} isOwner onChange={vi.fn()} />);
  const button = screen.getByRole('button', { name: 'Edit favorite categories' });
  expect(button.textContent).toBe('');
  mocks.search.mockResolvedValue({ data: { categories: { items: [] } } });
  fireEvent.click(button);
  expect(screen.getByText('Select, max 3')).toBeTruthy();
});
