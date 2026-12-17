// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import BookDiary from './BookDiary';
import { reread, setDeadline } from './api';

vi.mock('./api', () => ({
  reread: vi.fn().mockResolvedValue(undefined),
  setDeadline: vi.fn().mockResolvedValue(undefined),
}));

afterEach(cleanup);

const entry = {
  activeBookId: 'id',
  number: 1,
  pageCount: 320,
  forecast: '2026-12-24',
  dailyFraction: 0.05,
  deadline: null,
  history: [{ number: 1, started: '2026-12-01', finished: '2026-12-17', seconds: 120 }],
};

it('confirms a reread before resetting and refreshes the list', async () => {
  const refresh = vi.fn();
  render(
    <BookDiary
      dialog="restart"
      onClose={vi.fn()}
      entry={entry}
      fraction={1}
      today="2026-12-17"
      refresh={refresh}
    />,
  );
  expect(reread).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByText('Начать заново'));
  await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(reread).toHaveBeenCalledWith('id', 1);
});

it('shows a pace for paper and a percentage for EPUB', () => {
  const props = {
    dialog: 'plan' as const,
    onClose: vi.fn(),
    fraction: 0.65,
    today: '2026-12-17',
    refresh: vi.fn(),
  };
  const { rerender } = render(<BookDiary {...props} entry={entry} />);
  expect(screen.getByText(/16 стр/)).toBeTruthy();
  rerender(<BookDiary {...props} entry={{ ...entry, pageCount: null }} />);
  expect(screen.getByText(/5%/)).toBeTruthy();
});

it('calculates and saves the required daily pace for a chosen finish date', async () => {
  const refresh = vi.fn();
  render(
    <BookDiary
      dialog="plan"
      onClose={vi.fn()}
      entry={entry}
      fraction={0.65}
      today="2026-12-17"
      refresh={refresh}
    />,
  );
  fireEvent.change(screen.getByLabelText('Когда хотите закончить книгу?'), {
    target: { value: '2026-12-31' },
  });
  expect(screen.getByText(/8 стр. в день/)).toBeTruthy();
  fireEvent.click(screen.getByText('Сохранить'));
  await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
  expect(setDeadline).toHaveBeenCalledWith('id', 1, '2026-12-31');
});

it('shows only a known forecast or the personal target on the card', () => {
  const props = { fraction: 0.65, today: '2026-12-17', refresh: vi.fn(), onClose: vi.fn() };
  const { rerender } = render(
    <BookDiary {...props} entry={{ ...entry, forecast: null, dailyFraction: null }} />,
  );
  expect(screen.queryByText(/прогноза/i)).toBeNull();
  rerender(<BookDiary {...props} entry={entry} />);
  expect(screen.getByText(/Прогноз · 24/)).toBeTruthy();
  expect(screen.queryByText(/16 стр/)).toBeNull();
  rerender(<BookDiary {...props} entry={{ ...entry, deadline: '2026-12-31' }} />);
  expect(screen.getByText(/План · 31.*8 стр/)).toBeTruthy();
  expect(screen.queryByText(/Прогноз/)).toBeNull();
});
