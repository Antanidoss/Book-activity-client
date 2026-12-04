// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ update: vi.fn(), dispatch: vi.fn() }));
vi.mock('app/language', () => ({ translate: (value: string) => value, useLanguage: () => {} }));
vi.mock('api', () => ({ userApi: { updateUser: mocks.update }, isBadStatusCode: (status: number) => status >= 400 }));
vi.mock('store', () => ({ useAppDispatch: () => mocks.dispatch, useAppSelector: () => ({ id: '1', userName: 'Jane' }), userSelectors: { curUser: () => {} }, setCurrentUser: (user: unknown) => user }));
import EditProfile from './EditProfile';
import AboutMe from '../aboutMe/AboutMe';

beforeAll(() => { window.matchMedia = vi.fn().mockReturnValue({ matches: false, addListener: vi.fn(), removeListener: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() }); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

it('opens the biography editor across the about section', () => {
  render(<AboutMe aboutMe="Bio" edit={<EditProfile field="description" userName="Jane" description="Bio" onEditProfile={() => {}} disabled={false} onEditing={() => {}} />} />);
  fireEvent.click(screen.getByRole('button', { name: 'Edit about me' }));
  const form = screen.getByLabelText('About me').closest('form')!;
  expect(form.style.width).toBe('100%');
  expect(form.parentElement!.style.flexWrap).toBe('wrap');
});

it('edits the name while preserving the biography', async () => {
  mocks.update.mockResolvedValue({ status: 200 });
  const onEdit = vi.fn();
  render(<EditProfile field="userName" userName="Jane" description="Bio" onEditProfile={onEdit} disabled={false} onEditing={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Edit name' }));
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Jo' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(onEdit).toHaveBeenCalledWith('Jo', 'Bio'));
  expect(mocks.update).toHaveBeenCalledWith('Jo', 'Bio');
});

it('keeps the form open when saving fails', async () => {
  mocks.update.mockRejectedValue(new Error('offline'));
  const onEdit = vi.fn();
  render(<EditProfile field="description" userName="Jane" description="Bio" onEditProfile={onEdit} disabled={false} onEditing={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Edit about me' }));
  fireEvent.change(screen.getByLabelText('About me'), { target: { value: '' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(mocks.update).toHaveBeenCalledWith('Jane', ''));
  expect(screen.getByLabelText('About me')).toBeTruthy();
  expect(onEdit).not.toHaveBeenCalled();
});
