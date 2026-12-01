// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ update: vi.fn(), validate: vi.fn().mockResolvedValue({ numberPagesRead: 20 }) }));
vi.mock('api', () => ({ activeBookApi: { updateActiveBook: mocks.update }, isBadStatusCode: (status: number) => status > 204 }));
vi.mock('antd', () => {
 const Box = ({ children }: any) => <div>{children}</div>;
 const Form = Object.assign(Box, { useForm: () => [{ validateFields: mocks.validate, getFieldValue: () => 20, setFieldValue: vi.fn(), setFields: vi.fn() }], Item: Box });
 return { Form, Input: () => <input />, InputNumber: () => <input />, Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>, Modal: ({ children, footer, open }: any) => open ? <div>{children}{footer}</div> : null, message: { success: vi.fn(), error: vi.fn() } };
});
import UpdateActiveBook from './index';
afterEach(() => { cleanup(); vi.clearAllMocks(); });
it('updates displayed progress after the server saves it', async () => {
 mocks.update.mockResolvedValueOnce({ status: 200 });
 const onUpdate = vi.fn();
 render(<UpdateActiveBook activeBook={{ id: 'book', numberPagesRead: 10, totalNumberPages: 100 } as any} onUpdate={onUpdate} trigger="Edit" />);
 fireEvent.click(screen.getByText('Edit'));
 fireEvent.click(screen.getByText('Submit'));
 await waitFor(() => expect(onUpdate).toHaveBeenCalledWith(20));
 expect(mocks.update).toHaveBeenCalledWith('book', 20);
});

it('keeps the progress form open when saving fails', async () => {
 mocks.update.mockRejectedValueOnce(new Error('offline'));
 const onUpdate = vi.fn();
 render(<UpdateActiveBook activeBook={{ id: 'book', numberPagesRead: 10, totalNumberPages: 100 } as any} onUpdate={onUpdate} trigger="Edit" />);
 fireEvent.click(screen.getByText('Edit'));
 fireEvent.click(screen.getByText('Submit'));
 await waitFor(() => expect(mocks.update).toHaveBeenCalled());
 expect(screen.getByText('Submit')).toBeTruthy();
 expect(onUpdate).not.toHaveBeenCalled();
});
