// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('antd', () => {
  const Form = { Item: ({ children }: any) => <div>{children}</div> };

  return {
    Form,
    Select: ({ onSearch, options }: any) => (
      <div>
        <input aria-label="search" onChange={(e) => onSearch(e.target.value)} />
        {options.map((o: any) => (
          <div key={o.value}>{o.label}</div>
        ))}
      </div>
    ),
    Spin: () => <div>Loading</div>,
  };
});
import { DebounceSelect } from './DebounceSelect';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it('cancels a pending search when the component is removed', () => {
  vi.useFakeTimers();
  const fetchOptions = vi.fn().mockResolvedValue([]);
  const { unmount } = render(
    <DebounceSelect<{ value: string; label: string }>
      fetchOptions={fetchOptions}
      transformToOptions={(x) => x}
      debounceTimeout={100}
      fieldName="test"
    />,
  );
  fireEvent.change(screen.getByLabelText('search'), { target: { value: 'a' } });
  unmount();
  act(() => vi.advanceTimersByTime(100));
  expect(fetchOptions).not.toHaveBeenCalled();
});
it('does not show an old result after a newer search starts', async () => {
  vi.useFakeTimers();
  let resolve!: (value: { value: string; label: string }[]) => void;
  const fetchOptions = vi
    .fn()
    .mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    )
    .mockResolvedValue([]);
  render(
    <DebounceSelect<{ value: string; label: string }>
      fetchOptions={fetchOptions}
      transformToOptions={(x) => x}
      debounceTimeout={100}
      fieldName="test"
    />,
  );
  fireEvent.change(screen.getByLabelText('search'), { target: { value: 'old' } });
  act(() => vi.advanceTimersByTime(100));
  fireEvent.change(screen.getByLabelText('search'), { target: { value: 'new' } });
  await act(async () => resolve([{ value: 'old', label: 'Old result' }]));
  expect(screen.queryByText('Old result')).toBeNull();
});
