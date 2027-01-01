// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { translate } from 'app/language';
import ShelfTabs from './ShelfTabs';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() }));
vi.mock('api', () => ({ instanceAxios: api }));
const props = { value: 'All', version: 0, onChange: vi.fn(), onRefresh: vi.fn() };
const defaults = ['Reading', 'Finished', 'Want to read'];
const shelf = {
  id: '90000000-0000-4000-8000-000000000001',
  name: 'Summer',
  isPublic: true,
  count: 2,
  containsBook: false,
};
const order = ['Finished', shelf.id, 'Reading', 'Want to read'];
const layout = { data: { shelves: [shelf], order } };

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function labels() {
  return screen.getAllByRole('radio').map((radio) => radio.getAttribute('aria-label'));
}

async function openMenu(action: string) {
  fireEvent.click(await screen.findByRole('button', { name: /Summer/ }));
  fireEvent.click(await screen.findByRole('menuitem', { name: translate(action) }));
}

it.each(['Reading', 'Finished', 'Want to read', shelf.id])(
  'selects %s when it is first in the saved order',
  async (first) => {
    const saved = [first, ...order.filter((id) => id !== first)];
    api.get.mockResolvedValue({ data: { shelves: [shelf], order: saved, allIndex: 2 } });
    render(<ShelfTabs {...props} value={undefined} />);
    expect(props.onChange).not.toHaveBeenCalled();
    await waitFor(() => expect(props.onChange).toHaveBeenCalledWith(first));
    expect(props.onChange).toHaveBeenCalledOnce();
  },
);

it('defaults All to first for legacy layouts and restores its saved position on refresh', async () => {
  api.get
    .mockResolvedValueOnce(layout)
    .mockResolvedValueOnce({ data: { shelves: [], order: defaults, allIndex: 3 } });
  const { rerender } = render(<ShelfTabs {...props} />);
  fireEvent.click(await screen.findByRole('radio', { name: shelf.name }));
  expect(props.onChange).toHaveBeenCalledWith(shelf.id);
  expect(api.get).toHaveBeenCalledWith('/shelves/layout', { timeout: 10_000 });
  expect(labels()).toEqual(
    ['All', 'Finished', 'Summer', 'Reading', 'Want to read'].map((key) => translate(key)),
  );
  rerender(<ShelfTabs {...props} version={1} />);
  await waitFor(() => expect(labels()).toEqual([...defaults, 'All'].map((key) => translate(key))));
  expect(props.onChange).toHaveBeenCalledOnce();
  expect(screen.getByRole<HTMLInputElement>('radio', { name: translate('All') }).checked).toBe(
    true,
  );
});

it('keeps the default filters usable after failed or malformed loads and can retry', async () => {
  api.get
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce({ data: { shelves: [null], order } })
    .mockResolvedValueOnce(layout);
  render(<ShelfTabs {...props} value={undefined} />);
  fireEvent.click(await screen.findByRole('button', { name: translate('Try again') }));
  expect(props.onChange).toHaveBeenCalledWith('All');
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(2));
  fireEvent.click(screen.getByRole('radio', { name: translate('Reading') }));
  expect(props.onChange).toHaveBeenCalledWith('Reading');
  fireEvent.click(screen.getByRole('button', { name: translate('Try again') }));
  await screen.findByRole('radio', { name: shelf.name });
});

it('ignores a late response from the previous version', async () => {
  let finish!: (data: typeof layout) => void;
  api.get
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    )
    .mockResolvedValueOnce({ data: { shelves: [], order: defaults } });
  const { rerender } = render(<ShelfTabs {...props} />);
  rerender(<ShelfTabs {...props} version={1} />);
  await screen.findByRole('button', { name: translate('Create shelf') });
  await act(async () => finish(layout));
  expect(labels()).toEqual(['All', ...defaults].map((key) => translate(key)));
});

it('reloads a conflicting order and leaves a shelf that was deleted elsewhere', async () => {
  api.get
    .mockResolvedValueOnce(layout)
    .mockResolvedValueOnce({ data: { shelves: [], order: defaults } });
  api.put.mockRejectedValueOnce({ response: { data: { errorCode: 4207 } } });
  render(<ShelfTabs {...props} value={shelf.id} />);
  await openMenu('Move left');
  await waitFor(() => expect(props.onChange).toHaveBeenCalledWith('All'));
  expect(api.get).toHaveBeenCalledTimes(2);
  expect(props.onRefresh).not.toHaveBeenCalled();
});

it('moves All by keyboard and rolls back a failed move', async () => {
  api.get.mockResolvedValue(layout);
  api.put.mockRejectedValueOnce(new Error()).mockResolvedValueOnce({});
  render(<ShelfTabs {...props} />);
  await screen.findByRole('radio', { name: shelf.name });
  const all = screen.getByRole('radio', { name: translate('All') });
  fireEvent.keyDown(all, { key: 'ArrowLeft', altKey: true });
  expect(api.put).not.toHaveBeenCalled();
  fireEvent.keyDown(all, { key: 'ArrowRight', altKey: true });
  await waitFor(() =>
    expect(screen.getByRole<HTMLButtonElement>('button', { name: /Summer/ }).disabled).toBe(false),
  );
  expect(labels()[0]).toBe(translate('All'));
  expect(props.onRefresh).not.toHaveBeenCalled();
  fireEvent.keyDown(all, { key: 'ArrowRight', altKey: true });
  await waitFor(() => expect(props.onRefresh).toHaveBeenCalledOnce());
  expect(api.put).toHaveBeenLastCalledWith('/shelves/order', [
    'Finished',
    'All',
    shelf.id,
    'Reading',
    'Want to read',
  ]);
  expect(labels()[1]).toBe(translate('All'));
  expect(props.onChange).not.toHaveBeenCalled();
});

function dragShelf(handle: HTMLElement, pointerType: string) {
  const tabs = screen.getAllByRole('radio').map((radio) => radio.closest('[data-shelf]')!);
  tabs.forEach((tab, index) => {
    tab.getBoundingClientRect = () => new DOMRect(index * 40, 0, 40, 30);
  });
  tabs[0].parentElement!.getBoundingClientRect = () => new DOMRect(0, 0, tabs.length * 40, 30);
  const left = handle.closest('[data-shelf]')!.getBoundingClientRect().left;
  const start = { pointerType, isPrimary: true, pointerId: 1, clientX: left + 20, clientY: 10 };
  const end = { ...start, clientX: tabs.length * 40 - 20 };
  fireEvent.pointerDown(handle, start);
  fireEvent.pointerMove(handle, end);
  expect(api.put).not.toHaveBeenCalled();

  return end;
}

it.each([
  ['mouse', shelf.id, shelf.name],
  ['touch', shelf.id, shelf.name],
  ['mouse', 'All', translate('All')],
  ['touch', 'All', translate('All')],
])(
  'drags with %s to move %s to the end without changing selection',
  async (pointerType, id, label) => {
    api.get.mockResolvedValue(layout);
    render(<ShelfTabs {...props} />);
    await screen.findByRole('radio', { name: shelf.name });
    const handle = await screen.findByRole(pointerType === 'mouse' ? 'radio' : 'button', {
      name: pointerType === 'mouse' ? label : translate('Shelf actions') + ' ' + label,
    });
    const end = dragShelf(handle, pointerType);
    fireEvent.pointerUp(handle, end);
    fireEvent.click(handle, { detail: 1 });
    await waitFor(() => expect(props.onRefresh).toHaveBeenCalledOnce());
    expect(api.put).toHaveBeenCalledWith('/shelves/order', [
      ...['All', ...order].filter((key) => key !== id),
      id,
    ]);
    expect(props.onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('menu')).toBeNull();
  },
);

it('cancels a touch drag without saving or blocking the next selection', async () => {
  api.get.mockResolvedValue(layout);
  render(<ShelfTabs {...props} />);
  const handle = await screen.findByRole('button', { name: /Summer/ });
  const target = screen.getByRole('radio', { name: translate('Reading') });
  const end = dragShelf(handle, 'touch');
  fireEvent.pointerCancel(handle, end);
  fireEvent.pointerUp(handle, end);
  // dnd-kit briefly suppresses the click generated by the gesture.
  await act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)));
  fireEvent.click(target, { detail: 1 });
  expect(api.put).not.toHaveBeenCalled();
  expect(props.onChange).toHaveBeenCalledWith('Reading');
});

it('keeps a newer layout if a pending move fails after a refresh', async () => {
  let fail!: () => void;
  api.get
    .mockResolvedValueOnce(layout)
    .mockResolvedValueOnce({ data: { shelves: [], order: defaults } });
  api.put.mockReturnValueOnce(
    new Promise((_, reject) => {
      fail = reject;
    }),
  );
  const { rerender } = render(<ShelfTabs {...props} />);
  const radio = await screen.findByRole('radio', { name: shelf.name });
  fireEvent.keyDown(radio, { key: 'ArrowLeft', altKey: true });
  expect(labels()[1]).toBe(shelf.name);
  rerender(<ShelfTabs {...props} version={1} />);
  await waitFor(() => expect(labels()).not.toContain(shelf.name));
  await act(async () => fail());
  expect(labels()).toEqual(['All', ...defaults].map((key) => translate(key)));
});

it('refreshes without selecting an invalid id when create returns no shelf', async () => {
  api.get.mockResolvedValue(layout);
  api.post.mockResolvedValue({ data: {} });
  render(<ShelfTabs {...props} />);
  fireEvent.click(await screen.findByRole('button', { name: translate('Create shelf') }));
  const dialog = within(await screen.findByRole('dialog'));
  fireEvent.change(dialog.getByRole('textbox'), { target: { value: 'Winter' } });
  fireEvent.click(dialog.getByRole('button', { name: translate('Create shelf') }));
  await waitFor(() => expect(props.onRefresh).toHaveBeenCalledOnce());
  expect(props.onChange).not.toHaveBeenCalled();
  expect(api.post).toHaveBeenCalledWith('/shelves', { name: 'Winter', isPublic: false });
  expect(labels()).toHaveLength(5);
});

it('keeps the draft on server errors and selects a newly created shelf', async () => {
  api.get.mockResolvedValue(layout);
  api.post
    .mockRejectedValueOnce({ response: { data: { errorCode: 4204 } } })
    .mockRejectedValueOnce({ response: { data: { errorCode: 4206 } } })
    .mockResolvedValueOnce({ data: { id: '90000000-0000-4000-8000-000000000002' } });
  render(<ShelfTabs {...props} />);
  fireEvent.click(await screen.findByRole('button', { name: translate('Create shelf') }));
  const dialog = within(await screen.findByRole('dialog'));
  const input = dialog.getByRole<HTMLInputElement>('textbox', { name: translate('Shelf name') });
  const create = dialog.getByRole<HTMLButtonElement>('button', { name: translate('Create shelf') });
  fireEvent.change(input, { target: { value: '   ' } });
  expect(create.disabled).toBe(true);
  fireEvent.change(input, { target: { value: '  Winter  ' } });
  const visibility = dialog.getByRole('switch', {
    name: translate('Show shelf on my profile'),
    description: translate(
      'When enabled, everyone can see the shelf name and all its books on your profile.',
    ),
  });
  expect(visibility.getAttribute('aria-checked')).toBe('false');
  fireEvent.click(visibility);
  fireEvent.click(create);
  await dialog.findByText(translate('Enter a shelf name of up to 100 characters on one line.'));
  fireEvent.click(create);
  await dialog.findByText(translate('You can create up to 10 personal shelves.'));
  expect(input.value).toBe('  Winter  ');
  expect(visibility.getAttribute('aria-checked')).toBe('true');
  expect(props.onRefresh).not.toHaveBeenCalled();
  fireEvent.click(create);
  await waitFor(() => expect(props.onRefresh).toHaveBeenCalledOnce());
  expect(props.onChange).toHaveBeenCalledWith('90000000-0000-4000-8000-000000000002');
  expect(api.post).toHaveBeenLastCalledWith('/shelves', { name: 'Winter', isPublic: true });
});

it.each([10, 11])('disables creation without hiding any of %i existing shelves', async (count) => {
  const shelves = Array.from({ length: count }, (_, i) => ({
    ...shelf,
    id: crypto.randomUUID(),
    name: 'Summer ' + i,
  }));
  api.get.mockResolvedValue({
    data: { shelves, order: [...defaults, ...shelves.map((s) => s.id)] },
  });
  render(<ShelfTabs {...props} />);
  await screen.findByRole('radio', { name: 'Summer 0' });
  expect(labels()).toHaveLength(count + 4);
  expect(
    screen.getByRole<HTMLButtonElement>('button', { name: translate('Create shelf') }).disabled,
  ).toBe(true);
});

it('blocks edits if the shelf visibility changed in another tab', async () => {
  api.get
    .mockResolvedValueOnce({ data: { shelves: [{ ...shelf, isPublic: false }], order } })
    .mockResolvedValueOnce(layout);
  const { rerender } = render(<ShelfTabs {...props} />);
  await openMenu('Edit shelf');
  const input = await screen.findByRole('textbox');
  fireEvent.change(input, { target: { value: 'Secret' } });
  rerender(<ShelfTabs {...props} version={1} />);
  await screen.findByText(translate('Reopen the shelf to check its current settings.'));
  expect(screen.getByRole<HTMLButtonElement>('button', { name: translate('Save') }).disabled).toBe(
    true,
  );
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(api.put).not.toHaveBeenCalled();
});

it('renames without overwriting visibility or changing the selection', async () => {
  api.get.mockResolvedValue(layout);
  render(<ShelfTabs {...props} value={shelf.id} />);
  await openMenu('Edit shelf');
  const input = await screen.findByRole<HTMLInputElement>('textbox');
  expect(input.value).toBe('Summer');
  expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
  fireEvent.change(input, { target: { value: '  Spring  ' } });
  expect(api.put).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: translate('Save') }));
  await waitFor(() => expect(props.onRefresh).toHaveBeenCalledOnce());
  expect(api.put).toHaveBeenCalledWith('/shelves/' + shelf.id, { name: 'Spring' });
  expect(props.onChange).not.toHaveBeenCalled();
});

it.each([true, false])('changes visibility to %s without renaming', async (isPublic) => {
  api.get.mockResolvedValue({ data: { shelves: [{ ...shelf, isPublic: !isPublic }], order } });
  render(<ShelfTabs {...props} value={shelf.id} />);
  await openMenu('Edit shelf');
  fireEvent.click(await screen.findByRole('switch'));
  fireEvent.click(screen.getByRole('button', { name: translate('Save') }));
  await waitFor(() => expect(props.onRefresh).toHaveBeenCalledOnce());
  expect(api.put).toHaveBeenCalledWith('/shelves/' + shelf.id, { name: shelf.name, isPublic });
  expect(props.onChange).not.toHaveBeenCalled();
});

it('confirms before removing the selected shelf and switches to All', async () => {
  api.get.mockResolvedValue(layout);
  render(<ShelfTabs {...props} value={shelf.id} />);
  await openMenu('Delete shelf');
  expect(api.delete).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole('button', { name: translate('Delete') }));
  await waitFor(() => expect(props.onRefresh).toHaveBeenCalledOnce());
  expect(api.delete).toHaveBeenCalledWith('/shelves/' + shelf.id);
  expect(props.onChange).toHaveBeenCalledWith('All');
});
