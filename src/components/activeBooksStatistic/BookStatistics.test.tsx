// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';

afterEach(cleanup);
const queryData = vi.hoisted(() => ({ quoteCount: 2, hasReview: true }));
afterEach(() => {
  queryData.quoteCount = 2;
  queryData.hasReview = true;
});
vi.mock('@apollo/client', () => ({
  gql: () => 'counts',
  useQuery: (query: string) =>
    query === 'counts'
      ? { data: { quotes: { totalCount: queryData.quoteCount }, bookNotes: { totalCount: 3 } } }
      : {
          data: {
            bookOpinions: {
              items: queryData.hasReview ? [{ grade: 5, description: 'Great book' }] : [],
            },
          },
        },
}));
vi.mock('query', () => ({ GET_BOOK_OPINION_BY_USER_ID: 'review' }));
vi.mock('components/common/Quotes', () => ({ default: () => <div>Quote list</div> }));
vi.mock('components/reader/api', () => ({
  readerApi: { notes: vi.fn().mockResolvedValue([{ id: 1 }, { id: 2 }]) },
}));
vi.mock('recharts', () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  BarChart: ({ children }: any) => <div>{children}</div>,
  Bar: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}));
import BookStatistics from './BookStatistics';
import { readerApi } from 'components/reader/api';

it('shows completion, note counts, quotes, review and daily progress', async () => {
  render(
    <BookStatistics
      book={{
        bookId: 'book',
        activeBookId: 'active',
        readingPercentage: 100,
        dailyProgress: [{ date: '01-01-2026', progress: 12 }],
      }}
      userId="user"
      isOwner
    />,
  );
  expect(screen.getByText(/100.0%/)).toBeTruthy();
  await waitFor(() => expect(screen.getByText(/Заметок:.*5/)).toBeTruthy());
  fireEvent.click(screen.getByText('Посмотреть цитаты'));
  expect(screen.getByText('Quote list')).toBeTruthy();
  fireEvent.click(screen.getByText('Посмотреть отзыв'));
  expect(screen.getByText(/Great book/)).toBeTruthy();
  fireEvent.click(screen.getByText('Показать данные графика'));
  expect(screen.getByText('01-01-2026')).toBeTruthy();
});

it('hides quote and review links when neither exists', () => {
  queryData.quoteCount = 0;
  queryData.hasReview = false;
  render(
    <BookStatistics
      book={{ bookId: 'book', activeBookId: 'active', readingPercentage: 20, dailyProgress: [] }}
      userId="user"
      isOwner
    />,
  );
  expect(screen.getByText(/Цитат:.*0/)).toBeTruthy();
  expect(screen.getByText(/Отзыв:.*Не оставлен/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Посмотреть цитаты' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Посмотреть отзыв' })).toBeNull();
});

it('closes the quote list when the last quote disappears', () => {
  const props = {
    book: { bookId: 'book', activeBookId: 'active', readingPercentage: 20, dailyProgress: [] },
    userId: 'user',
    isOwner: true,
  };
  const { rerender } = render(<BookStatistics {...props} />);
  fireEvent.click(screen.getByText('Посмотреть цитаты'));
  queryData.quoteCount = 0;
  rerender(<BookStatistics {...props} />);
  expect(screen.queryByText('Quote list')).toBeNull();
  expect(screen.queryByRole('button', { name: /quotes/ })).toBeNull();
  queryData.quoteCount = 1;
  rerender(<BookStatistics {...props} />);
  expect(screen.getByRole('button', { name: 'Посмотреть цитаты' })).toBeTruthy();
  expect(screen.queryByText('Quote list')).toBeNull();
});

it('does not load or show private notes for another reader', () => {
  vi.mocked(readerApi.notes).mockClear();
  render(
    <BookStatistics
      book={{ bookId: 'book', activeBookId: 'active', readingPercentage: 20, dailyProgress: [] }}
      userId="other"
      isOwner={false}
    />,
  );
  expect(screen.queryByText(/Заметок:/)).toBeNull();
  expect(readerApi.notes).not.toHaveBeenCalled();
});
it('handles an older statistics response without book detail fields', () => {
  vi.mocked(readerApi.notes).mockClear();
  render(<BookStatistics book={{ bookId: 'book' }} userId="user" isOwner />);
  expect(
    screen.getByText('Статистика книги недоступна. Обновите и перезапустите сервер.'),
  ).toBeTruthy();
  expect(readerApi.notes).not.toHaveBeenCalled();
});
