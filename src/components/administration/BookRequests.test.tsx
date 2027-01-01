// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import BookRequests from './BookRequests';

const mocks = vi.hoisted(() => ({ pending: vi.fn(), useExisting: vi.fn() }));
vi.mock('api/bookRequests', () => ({ bookRequests: mocks }));
vi.mock('@apollo/client', async (original) => ({
  ...(await original<typeof import('@apollo/client')>()),
  useQuery: () => ({
    data: {
      books: {
        totalCount: 2,
        items: [
          { id: 'catalog-id', title: 'Книга в каталоге', bookAuthors: [], isbn: '9780306406157' },
          { id: 'alternative', title: 'Другое издание', bookAuthors: [], isbn: null },
        ],
      },
    },
  }),
  useLazyQuery: () => [vi.fn()],
}));
window.matchMedia = vi
  .fn()
  .mockReturnValue({ matches: false, addListener: vi.fn(), removeListener: vi.fn() });
const request = {
  id: 'request-id',
  title: 'Книга читателя',
  isbn: '9780306406157',
  author: 'Автор заявки',
  submittedAt: '2026-12-10T12:00:00Z',
};

afterEach(() => {
  cleanup();
  mocks.pending.mockReset();
  mocks.useExisting.mockReset();
});

it('returns to the previous queue page after processing the only request on page three', async () => {
  const requests = Array.from({ length: 41 }, (_, i) => ({
    ...request,
    id: String(i + 1),
    title: `Request ${i + 1}`,
  }));
  mocks.pending.mockImplementation(async (skip: number) => ({
    items: requests.slice(skip, skip + 20),
    hasMore: skip + 20 < requests.length,
  }));
  mocks.useExisting.mockImplementation(async (id: string) => {
    const index = requests.findIndex((item) => item.id === id);
    if (index >= 0) requests.splice(index, 1);
  });
  render(<BookRequests />);
  const nextPage = async () => {
    const label = await screen.findByText('Следующие заявки');
    fireEvent.click(label.closest('button')!);
  };

  await nextPage();
  await screen.findByText('Request 21');
  await nextPage();
  await screen.findByText('Request 41');
  fireEvent.click(screen.getByRole('button', { name: 'Книга уже добавлена' }));
  fireEvent.click(screen.getByRole('radio', { name: /Книга в каталоге/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Подтвердить выбор' }));
  await waitFor(() => expect(mocks.useExisting).toHaveBeenCalledWith('41', 'catalog-id'));
  expect(await screen.findByText('Request 21')).toBeTruthy();
  expect(screen.queryByText('Request 1')).toBeNull();
  expect(mocks.pending.mock.calls.map(([skip]) => skip)).toEqual([0, 20, 40, 40, 20]);
});

it('opens the catalog creation form with the submitted title and ISBN', async () => {
  mocks.pending.mockResolvedValue({ items: [request], hasMore: false });
  render(<BookRequests />);
  fireEvent.click(await screen.findByRole('button', { name: 'Создать книгу' }));
  expect(screen.getByDisplayValue(request.title)).toBeTruthy();
  expect(screen.getByDisplayValue(request.isbn)).toBeTruthy();
  expect(screen.getByText(/Автор заявки/)).toBeTruthy();
});

it('keeps the submitted edition selected until confirmation finishes and allows a retry', async () => {
  let fail!: () => void;
  mocks.pending.mockResolvedValue({ items: [request], hasMore: false });
  mocks.useExisting.mockImplementationOnce(
    () =>
      new Promise<void>((_, reject) => {
        fail = () => reject(new Error('offline'));
      }),
  );
  render(<BookRequests />);
  fireEvent.click(await screen.findByRole('button', { name: 'Книга уже добавлена' }));
  const first = screen.getByRole<HTMLInputElement>('radio', { name: /Книга в каталоге/ });
  const other = screen.getByRole<HTMLInputElement>('radio', { name: /Другое издание/ });
  const confirm = screen.getByRole('button', { name: 'Подтвердить выбор' });
  fireEvent.click(first);
  fireEvent.click(confirm);
  expect(mocks.useExisting).toHaveBeenCalledWith(request.id, 'catalog-id');
  other.click();
  expect(first.checked).toBe(true);
  expect(screen.getByLabelText<HTMLInputElement>('Найти книгу в каталоге').disabled).toBe(true);
  fail();
  await waitFor(() => expect(other.disabled).toBe(false));
  fireEvent.click(other);
  fireEvent.click(confirm);
  await waitFor(() =>
    expect(mocks.useExisting).toHaveBeenLastCalledWith(request.id, 'alternative'),
  );
});

it('resolves the selected request using the selected catalog book and refreshes the queue', async () => {
  mocks.pending
    .mockResolvedValueOnce({ items: [request], hasMore: false })
    .mockResolvedValueOnce({ items: [], hasMore: false });
  mocks.useExisting.mockResolvedValue({});
  render(<BookRequests />);
  fireEvent.click(await screen.findByRole('button', { name: 'Книга уже добавлена' }));
  const confirm = screen.getByRole('button', { name: 'Подтвердить выбор' }) as HTMLButtonElement;
  expect(confirm.disabled).toBe(true);
  fireEvent.click(screen.getByRole('radio', { name: /Книга в каталоге/ }));
  fireEvent.click(confirm);
  await waitFor(() => expect(mocks.useExisting).toHaveBeenCalledWith(request.id, 'catalog-id'));
  expect(await screen.findByText('Нет заявок на рассмотрении')).toBeTruthy();
});
