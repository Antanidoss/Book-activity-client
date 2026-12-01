// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ ocr: vi.fn(), setNote: vi.fn() }));
vi.mock('api', () => ({ bookNoteApi: {}, ocrApi: { getTextOnImage: mocks.ocr } }));
vi.mock('commonComponents', () => ({ UploadImage: ({ onChange }: any) => <button onClick={() => onChange({ file: {} })}>Choose image</button> }));
vi.mock('antd/es/input/TextArea', () => ({ default: ({ onChange }: any) => <textarea onChange={onChange} /> }));
vi.mock('antd', () => {
  const Box = ({ children }: any) => <div>{children}</div>;
  const Form = Object.assign(Box, { useForm: () => [{ setFieldValue: mocks.setNote }], Item: Box });
  return { Form, Button: ({ children, onClick }: any) => <button onClick={onClick}>{children}</button>, Modal: ({ children, footer, open }: any) => open ? <div>{children}{footer}</div> : null, ColorPicker: () => null, Row: Box, Typography: { Paragraph: Box }, message: { error: vi.fn() } };
});
import AddBookNote from './index';
afterEach(() => { cleanup(); vi.resetAllMocks(); });
it('does not replace edits typed after starting OCR', async () => {
  let resolve!: (value: object) => void;
  mocks.ocr.mockReturnValue(new Promise(done => { resolve = done; }));
  render(<AddBookNote activeBookId="book" trigger="Add" />);
  fireEvent.click(screen.getByText('Add'));
  fireEvent.click(screen.getByText('Choose image'));
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'My newer text' } });
  await act(async () => resolve({ success: true, result: 'Recognized text' }));
  expect(mocks.setNote).not.toHaveBeenCalled();
});
it('uses only the latest image and ignores responses after closing', async () => {
  const resolve: ((value: object) => void)[] = [];
  mocks.ocr.mockImplementation(() => new Promise(done => resolve.push(done)));
  render(<AddBookNote activeBookId="book" trigger="Add" />);
  fireEvent.click(screen.getByText('Add'));
  fireEvent.click(screen.getByText('Choose image'));
  fireEvent.click(screen.getByText('Choose image'));
  await act(async () => resolve[1]({ success: true, result: 'Second image' }));
  await act(async () => resolve[0]({ success: true, result: 'First image' }));
  expect(mocks.setNote).toHaveBeenCalledExactlyOnceWith('note', 'Second image');
  fireEvent.click(screen.getByText('Choose image'));
  fireEvent.click(screen.getByText('Cancel'));
  await act(async () => resolve[2]({ success: true, result: 'Closed draft' }));
  expect(mocks.setNote).toHaveBeenCalledTimes(1);
});
