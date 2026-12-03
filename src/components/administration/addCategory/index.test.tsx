// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ add: vi.fn() }));
vi.mock('api', () => ({ bookApi: { addCategory: mocks.add } }));
import AddCategory from './index';
afterEach(() => { cleanup(); vi.clearAllMocks(); });
Object.defineProperty(window, 'matchMedia', { writable: true, value: () => ({ matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {} }) });
it('creates a category and selects the returned existing or new category', async () => {
  mocks.add.mockResolvedValue({ id: 'id', title: 'Fantasy' });
  const onAdded = vi.fn();
  render(<AddCategory onAdded={onAdded} />);
  fireEvent.change(screen.getByLabelText('New category'), { target: { value: '  Fantasy  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add category' }));
  await waitFor(() => expect(mocks.add).toHaveBeenCalledWith('Fantasy'));
  await waitFor(() => expect(onAdded).toHaveBeenCalledWith({ id: 'id', title: 'Fantasy' }));
});
