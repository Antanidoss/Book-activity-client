// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
  coverUrl: null,
  openLibraryCoverId: null,
  authors: 'Автор',
  grade: 4.5,
  match: null,
};
const analysis = {
  groups: ['fiction'],
  viewerId: 'reader',
  completed: true,
  feedback: null,
  match: null,
  traits: [],
};
const button = (name: string) => screen.getByRole('button', { name });
const click = (name: string) => fireEvent.click(button(name));

const features = (...keys: string[]) =>
  keys.map((key) => ({ key, score: 4, reason: 'По описанию.' }));

it('shows only favorite examples by group and ignores legacy recommendations', async () => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      completed: 9,
      favorites: 6,
      traits: [{ key: 'style', count: 6, total: 6, examples: [] }],
      recommendation: { ...book, title: 'Общий совет' },
      sections: [
        {
          group: 'fiction',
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
        {
          group: 'business',
          traits: [],
          axes: [
            { key: 'application', score: 2, total: 3, examples: [{ ...book, title: 'План' }] },
            {
              key: 'focus',
              score: 4,
              total: 2,
              examples: [
                { ...book, id: 'plan', title: 'Стратегический план' },
                { ...book, id: 'work', title: 'Работа', grade: 5 },
              ],
            },
          ],
          recommendation: { ...book, id: 'business', title: 'Переговоры', match: 81, grade: null },
        },
      ],
    },
  });
  render(<ReaderDna />, { wrapper: MemoryRouter });
  expect(await screen.findByText('Исследователь характеров')).toBeTruthy();
  expect(screen.queryByText('Ценитель слова')).toBeNull();
  expect(screen.queryByText('Общий совет')).toBeNull();
  const business = within(screen.getByRole('region', { name: 'Бизнес и саморазвитие' }));
  expect(screen.queryByText(/Переговоры|Новая книга|Вам может понравиться/)).toBeNull();
  expect(screen.getByText('6 книг с вашей оценкой 4–5')).toBeTruthy();
  expect(button('Сложные герои 4 из 5').getAttribute('aria-pressed')).toBe('true');
  const fiction = within(screen.getByRole('region', { name: 'Художественная литература' }));
  expect(fiction.getByText('4,5')).toBeTruthy();
  expect(screen.getByText('Книга').closest('a')?.getAttribute('href')).toBe('/book?bookId=novel');
  click('Как это работает?');
  expect(button('Как это работает?').getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByText(/Всего прочитано книг — 9/).hidden).toBe(false);
  click('Юмор 2 из 2');
  expect(screen.queryByText('Книга')).toBeNull();
  expect(business.getByText('План')).toBeTruthy();
  expect(business.getByText(/3 книги/)).toBeTruthy();
  expect(button('Теория — Практика, 2 из 5').getAttribute('aria-pressed')).toBe('true');
  click('Стратегия — Тактика, 4 из 5');
  expect(business.queryByText('План')).toBeNull();
  expect(business.getByText(/2 книги/)).toBeTruthy();
  expect(business.getByText('Стратегический план').closest('a')?.getAttribute('href')).toBe(
    '/book?bookId=plan',
  );
  expect(business.getByText('4,5')).toBeTruthy();
  expect(business.getByText('Работа')).toBeTruthy();
  expect(screen.getByText('Вторая книга')).toBeTruthy();
  expect(screen.getByText('Исследователь характеров')).toBeTruthy();
  expect(screen.getByText('Вторая книга').closest('a')?.getAttribute('href')).toBe(
    '/book?bookId=second',
  );
  expect(screen.queryByText(/рекомендац/i)).toBeNull();
});

it('ignores legacy style recommendations and keeps the empty portrait', async () => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      completed: 2,
      favorites: 2,
      traits: [],
      sections: [],
      styleRecommendation: { ...book, match: 82 },
    },
  });
  render(<ReaderDna />, { wrapper: MemoryRouter });
  expect(await screen.findByText('Первые наблюдения')).toBeTruthy();
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.queryByText(/Похожая подача|Совпадение по подаче/)).toBeNull();
});

it('counts a started book once and explains its half weight before the first completion', async () => {
  const coverUrl = '/api/books/novel/cover?v=1';
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      completed: 0,
      favorites: 1,
      inProgress: 1,
      traits: [],
      sections: [
        {
          group: 'business',
          traits: [],
          axes: [
            {
              key: 'difficulty',
              score: 3,
              total: 1,
              examples: [{ ...book, title: 'Спроси маму', coverUrl }],
            },
          ],
          recommendation: null,
        },
      ],
    },
  });
  render(<ReaderDna />, { wrapper: MemoryRouter });
  const example = await screen.findByRole('link', { name: /Спроси маму/ });
  expect(within(example).getByAltText('').getAttribute('src')).toContain(
    '/api/books/novel/cover-300-1.webp',
  );
  expect(screen.getByText('1 книга с вашей оценкой 4–5')).toBeTruthy();
  expect(screen.getByText(/В процессе чтения — 1/)).toBeTruthy();
  expect(screen.queryByText(/Прочитайте книгу/)).toBeNull();
  click('Как это работает?');
  expect(screen.getByText(/учитываются с весом 50%/).hidden).toBe(false);
  expect(screen.getByText(/после завершения — 100%/)).toBeTruthy();
  expect(screen.getByText(/при анализе книги она получила 4 или 5 баллов из 5/)).toBeTruthy();
  expect(screen.getByText(/среднее.*шкал/i)).toBeTruthy();
  expect(button('Простое — Сложное, 3 из 5')).toBeTruthy();
});

it('filters unsupported and invalid axes by section, keeping only the first valid score', async () => {
  const axis = { key: 'application', score: 5, total: 1, examples: [book] };
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      completed: 1,
      favorites: 1,
      traits: [],
      sections: [
        {
          group: 'science',
          traits: [],
          axes: [
            null,
            { ...axis, key: 'focus' },
            { ...axis, key: 'unknown' },
            { ...axis, key: 'difficulty', score: 1.5 },
            { ...axis, key: 'guidance', total: 0 },
            { ...axis, score: 6 },
            axis,
            { ...axis, score: 1 },
          ],
        },
      ],
    },
  });
  render(<ReaderDna />, { wrapper: MemoryRouter });
  const science = within(
    await screen.findByRole('region', { name: 'Научно-популярная литература' }),
  );
  expect(science.getAllByRole('button')).toHaveLength(1);
  expect(button('Теория — Практика, 5 из 5')).toBeTruthy();
});

it.each([true, false])('hides old nonfiction metrics even with sections=%s', async (sectioned) => {
  const traits = [{ key: 'methods', count: 1, total: 1, examples: [book] }];
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      completed: 1,
      favorites: 1,
      traits,
      sections: sectioned ? [{ group: 'business', traits }] : undefined,
      interests: ['Наука'],
    },
  });
  render(<ReaderDna />, { wrapper: MemoryRouter });
  expect(await screen.findByText('Наука')).toBeTruthy();
  expect(screen.getByText('Первые наблюдения')).toBeTruthy();
  expect(screen.queryByText(/Методы|Книга|Бизнес и саморазвитие/)).toBeNull();
});

it('acknowledges the rating while no traits are available', async () => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: { completed: 0, favorites: 1, inProgress: 1, traits: [], sections: [] },
  });
  render(<ReaderDna />, { wrapper: MemoryRouter });
  expect(await screen.findByText(/Оценка учтена/)).toBeTruthy();
  expect(screen.queryByText('Ваши интересы')).toBeNull();
  expect(screen.queryByText(/Прочитайте книгу/)).toBeNull();
});

it('links interests in priority order even before the reader has traits', async () => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      completed: 1,
      favorites: 1,
      traits: [],
      sections: [],
      interests: ['Путешествия во времени', 'Археология'],
    },
  });
  render(<ReaderDna />, { wrapper: MemoryRouter });
  await screen.findByRole('heading', { name: 'Ваши интересы' });
  const links = screen.getAllByRole<HTMLAnchorElement>('link');
  expect(links.map((link) => link.textContent)).toEqual(['Путешествия во времени', 'Археология']);
  expect(links[0].pathname).toBe('/books');
  expect(new URLSearchParams(links[0].search).get('tag')).toBe('Путешествия во времени');
});

it('keeps earlier profile examples without presenting a global reader type', async () => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      completed: 3,
      favorites: 2,
      traits: [{ key: 'style', count: 2, total: 2, examples: [book] }],
      recommendation: null,
    },
  });
  render(<ReaderDna />, { wrapper: MemoryRouter });
  expect(await screen.findByText('Книга')).toBeTruthy();
  expect(screen.queryByText('Ценитель слова')).toBeNull();
});

it.each([0, 1])('does not infer a reader type from %i favorites', async (favorites) => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      completed: 1,
      favorites,
      traits: [],
      sections: favorites
        ? [
            {
              group: 'fiction',
              traits: [{ key: 'style', count: 1, total: 1, examples: [book] }],
              recommendation: null,
            },
          ]
        : [],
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
        traits: [
          ...features('characters', 'humor'),
          { key: 'history', score: 3, reason: 'Действие происходит в XVIII веке.' },
        ],
      },
    });
    render(<BookDna bookId="novel" />, { wrapper: MemoryRouter });
    expect(await screen.findByText('Исторический фон')).toBeTruthy();
    expect(screen.getByText('Художественная литература')).toBeTruthy();
    expect(screen.getByText('Что вас ждёт без спойлеров')).toBeTruthy();
    expect(screen.getByText('По результатам анализа книги')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Исторический фон, 3 из 5' }).children).toHaveLength(5);
    expect(screen.getByText('Действие происходит в XVIII веке.')).toBeTruthy();
    expect(screen.queryByText(/По чертам/)?.textContent).toBe(
      match == null ? undefined : `По чертам — ${match}%`,
    );
    expect(!!screen.queryByText('Сходство с любимыми книгами')).toBe(match != null);
    expect(!!screen.queryByText(/не предсказывает/)).toBe(match != null);
    expect(screen.queryByText(/недостаточно данных для сравнения/)).toBeNull();
    expect(!!screen.queryByText(/сложные герои и юмор/)).toBe(match === 71);
  },
);

it.each([1, 2, 5])('shows even one known fiction trait rated %i', async (score) => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      ...analysis,
      traits: [
        { key: 'characters', score, reason: 'У героев разные мотивы.' },
        { key: 'humor', score: 0, reason: 'Неизвестно.' },
      ],
    },
  });
  render(<BookDna bookId="novel" />, { wrapper: MemoryRouter });
  expect(await screen.findByText('ДНК книги')).toBeTruthy();
  expect(screen.getByRole('img', { name: `Сложные герои, ${score} из 5` })).toBeTruthy();
  expect(screen.getByText('У героев разные мотивы.')).toBeTruthy();
  expect(screen.queryByText('Юмор')).toBeNull();
});

it.each([
  {
    groups: ['science'],
    traits: [...features('depth', 'clarity'), { key: 'research', score: 6, reason: 'Ошибка' }],
  },
  {
    groups: ['business'],
    traits: [...features('practice', 'cases'), { key: 'steps', score: 2, reason: 'Слабо.' }],
  },
  { groups: undefined, traits: features('characters', 'history', 'style') },
  { groups: [], traits: features('characters', 'history', 'style') },
  { groups: ['science'], traits: features('clarity', 'depth', 'depth', 'unknown', 'history') },
])('hides the entire panel without usable fiction traits or scales for $groups', async (data) => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({ data: { ...analysis, match: 90, ...data } });
  const { container } = render(<BookDna bookId="novel" />, { wrapper: MemoryRouter });
  await waitFor(() => expect(container.childElementCount).toBe(0));
});

it('shows all distinct fiction traits even after several nonfiction traits', async () => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      ...analysis,
      groups: ['fiction', 'business'],
      traits: features(
        'practice',
        'methods',
        'humor',
        'humor',
        'history',
        'style',
        'choices',
        'emotion',
        'tension',
      ),
    },
  });
  render(<BookDna bookId="novel" />, { wrapper: MemoryRouter });
  expect(await screen.findByText('Сильные эмоции')).toBeTruthy();
  expect(screen.getAllByRole('img', { name: /4 из 5/ })).toHaveLength(6);
  expect(screen.getByText('Напряжённый сюжет')).toBeTruthy();
});

it('keeps only fiction traits on a mixed book without scales', async () => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      ...analysis,
      groups: ['fiction', 'business'],
      match: 74,
      sharedTraits: ['practice', 'humor'],
      traits: features('practice', 'methods', 'humor'),
    },
  });
  render(<BookDna bookId="novel" />, { wrapper: MemoryRouter });
  expect(await screen.findByText('Юмор')).toBeTruthy();
  expect(screen.getByText(/любимых книгах есть юмор/)).toBeTruthy();
  expect(screen.queryByText(/Практическое применение|Методы/i)).toBeNull();
});

it('shows distinct supported axes including low scores and midpoint without any traits', async () => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      ...analysis,
      groups: ['science'],
      match: 60,
      styleMatch: 0,
      formats: ['applied', 'dialogues', 'beginner'],
      axes: [
        null,
        { key: 'application', score: 1, source: 'readers' },
        { key: 'application', score: 5, source: 'ai' },
        { key: 'difficulty', score: 2, source: 'ai' },
        { key: 'guidance', score: 3, source: 'ai' },
        { key: 'illustration', score: 4, source: 'unknown' },
        { key: 'illustration', score: 0, source: 'readers' },
        { key: 'illustration', score: 2.5, source: 'ai' },
        { key: 'focus', score: 4, source: 'ai' },
        { key: 'other', score: 4, source: 'ai' },
      ],
    },
  });
  render(<BookDna bookId="novel" />, { wrapper: MemoryRouter });
  await screen.findByText('ДНК книги');
  expect(screen.getAllByRole('img', { name: /из 5/ })).toHaveLength(3);
  expect(screen.getByRole('img', { name: /Теория.*Практика.*1 из 5/ })).toBeTruthy();
  expect(screen.getByRole('img', { name: /Простое.*Сложное.*2 из 5/ }).children).toHaveLength(5);
  expect(screen.getByRole('heading', { name: 'Подача материала' })).toBeTruthy();
  expect(screen.getByRole('img', { name: /Концепции.*Инструкции.*3 из 5/ })).toBeTruthy();
  expect(screen.getByText('По результатам анализа книги')).toBeTruthy();
  expect(screen.getByText(/От 3 читателей/)).toBeTruthy();
  expect(screen.getByText(/По чертам.*60%/)).toBeTruthy();
  expect(screen.getByText(/По подаче.*0%/)).toBeTruthy();
  expect(screen.queryByText(/Прикладная|Для начинающих|Примеры диалогов/)).toBeNull();
});

it.each([{ axes: undefined }, { axes: [] }])(
  'hides legacy nonfiction traits and formats with axes=$axes',
  async ({ axes }) => {
    vi.spyOn(instanceAxios, 'get').mockResolvedValue({
      data: {
        ...analysis,
        groups: ['technology'],
        traits: features('implementation', 'exercises', 'prerequisites'),
        axes,
        formats: ['applied', 'dialogues', 'beginner'],
        match: 80,
      },
    });
    const { container } = render(<BookDna bookId="novel" />, { wrapper: MemoryRouter });
    await waitFor(() => expect(container.childElementCount).toBe(0));
  },
);

it('keeps fiction features on a mixed book alongside the business scale', async () => {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({
    data: {
      ...analysis,
      groups: ['fiction', 'business'],
      traits: features('humor', 'methods', 'steps'),
      axes: [{ key: 'focus', score: 5, source: 'ai' }],
    },
  });
  render(<BookDna bookId="novel" />, { wrapper: MemoryRouter });
  expect(await screen.findByText('Юмор')).toBeTruthy();
  expect(screen.getByRole('img', { name: /Стратегия.*Тактика.*5 из 5/ })).toBeTruthy();
  expect(screen.queryByText('Методы')).toBeNull();
});

it('retries failed analysis without showing diagnostic text or inventing a percentage', async () => {
  const get = vi
    .spyOn(instanceAxios, 'get')
    .mockRejectedValueOnce(new Error('diagnostics'))
    .mockResolvedValueOnce({ data: analysis });
  render(<BookDna bookId="novel" />, { wrapper: MemoryRouter });
  expect((await screen.findByRole('alert')).textContent).not.toContain('diagnostics');
  click('Повторить');
  await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  expect(screen.queryByText('ДНК книги')).toBeNull();
  expect(screen.queryByText(/%/)).toBeNull();
  expect(get).toHaveBeenCalledTimes(2);
});

function survey(data: object = analysis) {
  vi.spyOn(instanceAxios, 'get').mockResolvedValue({ data });
  const close = vi.fn();
  render(<ReadingFeedback book={book} onClose={close} />, { wrapper: MemoryRouter });

  return close;
}

const emptyAnswers = { liked: [], pace: null, mood: null };
const expand = 'Как подан материал?';

it('accepts ratings alone, starts blank and lets readers clear their last saved vote', async () => {
  const put = vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
  survey({
    ...analysis,
    groups: ['science'],
    axes: [{ key: 'application', score: 5, source: 'ai' }],
  });
  await screen.findByText(expand);
  expect(screen.queryByRole('radio')).toBeNull();
  click(expand);
  expect(screen.getAllByRole('radiogroup')).toHaveLength(4);
  expect(screen.queryByRole('radio', { checked: true })).toBeNull();
  const application = screen.getByRole('radiogroup', { name: 'Теория — Практика' });
  fireEvent.click(within(application).getByRole('radio', { name: '2' }));
  click('Сохранить ответы');
  await screen.findByText('Изменить ответы');
  expect(put).toHaveBeenCalledWith(
    '/api/dna/books/novel/feedback',
    { ...emptyAnswers, ratings: { application: 2 } },
    { headers: { 'X-Expected-User-Id': 'reader' } },
  );
  click('Изменить ответы');
  click(expand);
  expect(button('Сохранить ответы')).toHaveProperty('disabled', true);
  click('Сбросить шкалу Теория — Практика');
  click('Сохранить ответы');
  await screen.findByText('Изменить ответы');
  expect(put.mock.calls[1][1]).toEqual({ ...emptyAnswers, ratings: {} });
});

it('preserves saved ratings on unrelated edits and sends the entire changed set', async () => {
  const put = vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
  survey({
    ...analysis,
    groups: ['business'],
    axes: [],
    feedback: { ...emptyAnswers, ratings: { focus: 3, difficulty: 1 } },
  });
  await screen.findByText(expand);
  click(expand);
  const focus = screen.getByRole('radiogroup', { name: 'Стратегия — Тактика' });
  expect(within(focus).getByRole('radio', { checked: true })).toHaveProperty('value', '3');
  click('Размеренно');
  click('Сохранить ответы');
  await screen.findByText('Изменить ответы');
  expect(put.mock.calls[0][1]).toStrictEqual({ ...emptyAnswers, pace: 'steady' });
  click('Изменить ответы');
  click(expand);
  click('Сбросить шкалу Стратегия — Тактика');
  click('Сохранить ответы');
  await screen.findByText('Изменить ответы');
  expect(put.mock.calls[1][1]).toEqual({
    ...emptyAnswers,
    pace: 'steady',
    ratings: { difficulty: 1 },
  });
});

it('can remove the last pace answer while keeping an existing rating', async () => {
  const put = vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
  survey({
    ...analysis,
    groups: ['science'],
    axes: [],
    feedback: { ...emptyAnswers, pace: 'steady', ratings: { difficulty: 1 } },
  });
  await screen.findByText(expand);
  click('Размеренно');
  click('Сохранить ответы');
  await screen.findByText('Изменить ответы');
  expect(put.mock.calls[0][1]).toEqual({ ...emptyAnswers, ratings: { difficulty: 1 } });
});

it('does not resubmit a business-only vote when a reclassified book is rated again', async () => {
  const put = vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
  survey({
    ...analysis,
    groups: ['humanities'],
    axes: [],
    feedback: { ...emptyAnswers, ratings: { focus: 5 } },
  });
  await screen.findByText(expand);
  click(expand);
  const group = screen.getByRole('radiogroup', { name: 'Простое — Сложное' });
  fireEvent.click(within(group).getByRole('radio', { name: '3' }));
  click('Сохранить ответы');
  await screen.findByText('Изменить ответы');
  expect(put.mock.calls[0][1]).toEqual({ ...emptyAnswers, ratings: { difficulty: 3 } });
});

it.each([{ groups: ['fiction'], axes: [] }, { groups: ['business'] }, { groups: [], axes: [] }])(
  'hides the scales when unsupported for $groups',
  async (data) => {
    survey({ ...analysis, ...data });
    await screen.findByText('Сохранить ответы');
    expect(screen.queryByText(expand)).toBeNull();
  },
);

it('offers both groups and preserves earlier feedback after reclassification', async () => {
  const put = vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
  survey({
    ...analysis,
    groups: ['business', 'science'],
    feedback: { liked: ['humor'], pace: null, mood: null },
  });
  await screen.findByText('Юмор');
  expect(button('Юмор').getAttribute('aria-pressed')).toBe('true');
  expect(screen.queryByText('Герои')).toBeNull();
  expect(screen.queryByText(/сюжет/)).toBeNull();
  expect(screen.getByText('Какой у книги темп?')).toBeTruthy();
  click('Пошаговые инструкции');
  click('Доказательность');
  click('Сохранить ответы');
  await screen.findByText('Изменить ответы');
  expect(put).toHaveBeenCalledWith(
    '/api/dna/books/novel/feedback',
    { liked: ['humor', 'steps', 'evidence'], pace: null, mood: null },
    { headers: { 'X-Expected-User-Id': 'reader' } },
  );
});

it('lets readers combine book types without analysis and edit earlier answers', async () => {
  const put = vi.spyOn(instanceAxios, 'put').mockResolvedValue({ status: 204 });
  survey({
    ...analysis,
    groups: [],
    feedback: { liked: ['turningPoints'], pace: 'fast', mood: null },
  });
  await screen.findByText('Переломные моменты');
  expect(button('Биографии и мемуары').getAttribute('aria-pressed')).toBe('true');
  expect(screen.queryByText('Герои')).toBeNull();
  click('История и философия');
  click('Аргументы');
  click('Техническая и учебная литература');
  click('Упражнения');
  click('Сохранить ответы');
  await screen.findByText('Изменить ответы');
  expect(put).toHaveBeenCalledWith(
    '/api/dna/books/novel/feedback',
    { liked: ['turningPoints', 'arguments', 'exercises'], pace: 'fast', mood: null },
    { headers: { 'X-Expected-User-Id': 'reader' } },
  );
});

it('keeps feedback compatible with servers that only accept the original traits', async () => {
  survey({ ...analysis, groups: undefined });
  expect(await screen.findByText('Герои')).toBeTruthy();
  expect(screen.queryByText('К каким типам относится книга?')).toBeNull();
  expect(screen.queryByText('Методы')).toBeNull();
});

it('skips feedback without saving or submitting an empty answer', async () => {
  const put = vi.spyOn(instanceAxios, 'put');
  const close = survey({ ...analysis, groups: [] });
  await screen.findByText('Сохранить ответы');
  expect(button('Сохранить ответы')).toHaveProperty('disabled', true);
  click('Художественная литература');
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
