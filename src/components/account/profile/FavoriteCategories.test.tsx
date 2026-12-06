// @vitest-environment jsdom
import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('@apollo/client', () => ({ useLazyQuery: () => [vi.fn()] }));
vi.mock('query', () => ({ GET_CATEGORIES_BY_TITLE: 'categories' }));
import FavoriteCategories from './FavoriteCategories';

afterEach(cleanup);
it('shows public categories without editing controls', () => {
  render(<FavoriteCategories categories={[{ id: '1', title: 'History' }]} />);
  expect(screen.getByText('History')).toBeTruthy();
  expect(screen.queryByRole('button')).toBeNull();
});
