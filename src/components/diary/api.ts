import { instanceAxios } from 'api/instanceAxios';

export type GoalsInput = {
  minutes: number | null;
  days: number | null;
  books: number | null;
};

export type GoalCompletion = {
  kind: keyof GoalsInput;
  periodStart: string;
  target: number;
};

export interface DiaryEntry {
  activeBookId: string;
  number: number;
  pageCount: number | null;
  dailyFraction: number | null;
  forecast: string | null;
  deadline: string | null;
  history: { number: number; started: string; finished: string | null; seconds: number }[];
}

export interface Diary {
  goals: GoalsInput & { timeZone: string; pages: number | null };
  goalHistory?: GoalCompletion[];
  booksPerHour?: number | null;
  today: string;
  pages: number;
  minutes: number;
  days: number;
  books: number;
  streak: number;
  record: number;
  readToday: boolean;
  totalBooks: number;
  totalReadings: number;
  totalSeconds: number;
  sessionCount: number;
  pagesPerHour: number | null;
  entries: DiaryEntry[];
}

const url = '/api/diary';

export interface ReadingMonth {
  books: number;
  pages: number;
  incompletePages: boolean;
  days: number;
  streak: number;
  titles: string[];
}

export async function getReadingMonth(month: string, signal: AbortSignal) {
  const { data } = await instanceAxios.get<ReadingMonth>(url + '/month', {
    params: { month: month + '-01' },
    signal,
  });

  return data;
}

export async function prepareReadingStory(file: File, signal: AbortSignal) {
  const path = url + '/month/story';
  const image = new URL(instanceAxios.getUri({ url: path + '.png' }), location.origin);
  if (image.protocol !== 'https:') throw new Error('Telegram stories require HTTPS');

  const form = new FormData();
  form.append('image', file);
  const { data } = await instanceAxios.post<{ key: string }>(path, form, { signal });
  if (!data?.key) throw new Error('Missing story key');
  image.searchParams.set('key', data.key);

  return image.href;
}

export async function getDiary(query: string) {
  const { data } = await instanceAxios.get<Diary>(url + '?' + query);

  return data;
}

export async function saveGoals(input: GoalsInput) {
  await instanceAxios.put(url + '/goals', input);
}

export async function reread(id: string, number: number) {
  await instanceAxios.post(url + '/' + id + '/reread', number, {
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function setDeadline(id: string, number: number, deadline: string | null) {
  await instanceAxios.put(url + '/' + id + '/deadline', { number, deadline });
}
