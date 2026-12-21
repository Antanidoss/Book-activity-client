// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { instanceAxios } from 'api/instanceAxios';
import BookDna from './BookDna';
import ReaderDna from './ReaderDna';
import ReadingFeedback from './ReadingFeedback';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const book = {
  id: 'novel',
  title: 'Книга',
  imageDataBase64: null,
  openLibraryCoverId: null,
  authors: 'Автор',
  grade: 4.5,
  match: null,
};
const analysis = { viewerId: 'reader', completed: true, feedback: null, match: null, traits: [] };
const button = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => fireEvent.click(button(name));

it('uses the strongest trait, switches examples and links to the recommended book', async () => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      completed: 9,
      favorites: 6,
      traits: [
        { key: 'characters', count: 4, total: 5, examples: [book] },
        {
          key: 'humor',
          count: 2,
          total: 2,
          examples: [{ ...book, id: 'second', title: 'Вторая книга', grade: 5 }],
        },
      ],
      recommendation: {
        ...book,
        id: 'recommendation',
        title: 'Новая книга',
        match: 83,
        grade: null,
      },
    },
  });
  render(<ReaderDna />, { wrapper: MemoryRouter });
  expect(await screen.findByText('Исследователь характеров')).toBeTruthy();
  expect(screen.getByText('6 книг с вашей оценкой 4–5')).toBeTruthy();
  expect(button('Сложные герои 4 из 5').getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText('4,5')).toBeTruthy();
  expect(screen.getByText('Книга').closest('a')?.getAttribute('href')).toBe('/book?bookId=novel');
  click('Как это работает?');
  expect(button('Как это работает?').getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByText(/Всего прочитано книг — 9/).hidden).toBe(false);
  click('Юмор 2 из 2');
  expect(screen.queryByText('Книга')).toBeNull();
  expect(screen.getByText('Вторая книга')).toBeTruthy();
  expect(screen.getByText('Исследователь характеров')).toBeTruthy();
  expect(screen.getByText(/83%/).closest('a')?.getAttribute('href')).toBe(
    '/book?bookId=recommendation',
  );
});

it.each([0, 1])('does not infer a reader type from %i favorites', async (favorites) => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      completed: 1,
      favorites,
      traits: favorites ? [{ key: 'style', count: 1, total: 1, examples: [book] }] : [],
      recommendation: null,
    },
  });
  render(<ReaderDna />, { wrapper: MemoryRouter });
  expect(await screen.findByText('Первые наблюдения')).toBeTruthy();
  expect(screen.queryByText('Ценитель слова')).toBeNull();
  expect(screen.queryByText('Вам может понравиться')).toBeNull();
  expect(!!screen.queryByText('Книга')).toBe(Boolean(favorites));
});

it.each([0, 71, null])(
  'keeps a real match of %s and displays the book score and reason',
  async (match) => {
    vi.spyOn(instanceAxios, 'get').mockResolvedValue({
      data: {
        ...analysis,
        match,
        sharedTraits: match === 71 ? ['characters', 'humor'] : [],
        traits: [{ key: 'history', score: 3, reason: 'Действие происходит в XVIII веке.' }],
      },
    });
    render(<BookDna bookId="novel" />, { wrapper: MemoryRouter });
    expect(await screen.findByText('Исторический фон')).toBeTruthy();
    expect(screen.getByRole('img', { name: '3 из 5' })).toBeTruthy();
    expect(screen.getByText('Действие происходит в XVIII веке.')).toBeTruthy();
    expect(screen.queryByText(/\d+%/)?.textContent).toBe(match == null ? undefined : match + '%');
    expect(!!screen.queryByText(/не предсказывает/)).toBe(match != null);
    expect(!!screen.queryByText(/сложные герои и юмор/)).toBe(match === 71);
  },
);

it('retries failed analysis without showing diagnostic text or inventing a percentage', async () => {
  const get = vi
    .spyOn(instanceAxios, 'get')
    .mockRejectedValueOnce(new Error('diagnostics'))
    .mockResolvedValueOnce({ data: analysis });
  render(<BookDna bookId="novel" />, { wrapper: MemoryRouter });
  expect((await screen.findByRole('alert')).textContent).not.toContain('diagnostics');
  click('Повторить');
  expect(await screen.findByText('Для этой книги пока нет анализа.')).toBeTruthy();
  expect(screen.queryByText(/%/)).toBeNull();
  expect(get).toHaveBeenCalledTimes(2);
});

function survey(data: object = analysis) {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({ data });
  const close = vi.fn();
  render(<ReadingFeedback book={book} onClose={close} />, { wrapper: MemoryRouter });

  return close;
}

it('skips feedback without saving or submitting an empty answer', async () => {
  const put = vi.spyOn(instanceAxios, 'put');
  const close = survey();
  await screen.findByText('Сохранить ответы');
  expect(button('Сохранить ответы')).toHaveProperty('disabled', true);
  click('Герои');
  click('Герои');
  expect(button('Сохранить ответы')).toHaveProperty('disabled', true);
  click('Пропустить');
  expect(close).toHaveBeenCalledOnce();
  expect(put).not.toHaveBeenCalled();
});

it('preloads feedback, keeps edits after a validation error and allows saving partial edits', async () => {
  const put = vi
    .spyOn(instanceAxios, 'put')
    .mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 400, data: { errorCode: 400, message: 'diagnostics' } },
    })
    .mockResolvedValue({ status: 204 });
  survey({ ...analysis, feedback: { liked: ['humor'], pace: 'slow', mood: 'mixed' } });
  await screen.findByText('Юмор');
  expect(button('Юмор').getAttribute('aria-pressed')).toBe('true');
  click('Герои');
  click('Размеренно');
  click('Смешанное');
  click('Сохранить ответы');
  const error = await screen.findByRole('alert');
  expect(error.textContent).toContain('Проверьте ответы');
  expect(error.textContent).not.toContain('diagnostics');
  expect(button('Герои').getAttribute('aria-pressed')).toBe('true');
  expect(button('Медленно').getAttribute('aria-pressed')).toBe('false');
  expect(button('Размеренно').getAttribute('aria-pressed')).toBe('true');
  click('Сохранить ответы');
  await screen.findByText('Юмор · Герои · Размеренно');
  expect(put).toHaveBeenLastCalledWith(
    '/api/dna/books/novel/feedback',
    {
      liked: ['humor', 'characters'],
      pace: 'steady',
      mood: null,
    },
    { headers: { 'X-Expected-User-Id': 'reader' } },
  );
  click('Изменить ответы');
  click('Юмор');
  click('Герои');
  click('Размеренно');
  click('Светлое');
  click('Сохранить ответы');
  await waitFor(() =>
    expect(put).toHaveBeenLastCalledWith(
      '/api/dna/books/novel/feedback',
      {
        liked: [],
        pace: null,
        mood: 'light',
      },
      { headers: { 'X-Expected-User-Id': 'reader' } },
    ),
  );
});

it('prevents feedback if the book is no longer completed', async () => {
  survey({ ...analysis, completed: false });
  expect((await screen.findByRole('alert')).textContent).toContain('после завершения чтения');
  expect(screen.queryByText('Сохранить ответы')).toBeNull();
});
