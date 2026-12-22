import { Button } from 'antd';
import { instanceAxios } from 'api/instanceAxios';
import { translate } from 'app/language';
import { useEffect, useState, type ReactNode } from 'react';
import styles from './dna.module.css';

export const traits = {
  characters: 'Сложные герои',
  emotion: 'Сильные эмоции',
  choices: 'Моральный выбор',
  tension: 'Напряжённый сюжет',
  history: 'Исторический фон',
  humor: 'Юмор',
  atmosphere: 'Атмосфера',
  style: 'Стиль автора',
  practice: 'Практическое применение',
  cases: 'Разбор кейсов',
  methods: 'Методы',
  strategy: 'Стратегия',
  psychology: 'Психология общения',
  steps: 'Пошаговые инструкции',
  depth: 'Глубина разбора',
  clarity: 'Ясность изложения',
  research: 'Исследования',
  discoveries: 'Открытия',
  evidence: 'Доказательность',
  journey: 'Жизненный путь',
  personality: 'Личность героя',
  turningPoints: 'Переломные моменты',
  era: 'Эпоха',
  ideas: 'Идеи',
  arguments: 'Аргументы',
  context: 'Контекст',
  perspectives: 'Разные точки зрения',
  examples: 'Примеры',
  exercises: 'Упражнения',
  implementation: 'Реализация на практике',
  prerequisites: 'Необходимые знания',
};

export type Trait = keyof typeof traits;

export const groupNames = {
  fiction: 'Художественная литература',
  business: 'Бизнес и саморазвитие',
  science: 'Научно-популярная литература',
  biography: 'Биографии и мемуары',
  humanities: 'История и философия',
  technology: 'Техническая и учебная литература',
};

export type Group = keyof typeof groupNames;

export const groupTraits: Record<Group, Trait[]> = {
  fiction: [
    'characters',
    'emotion',
    'choices',
    'tension',
    'history',
    'humor',
    'atmosphere',
    'style',
  ],
  business: ['practice', 'cases', 'methods', 'strategy', 'psychology', 'steps'],
  science: ['depth', 'clarity', 'research', 'discoveries', 'evidence'],
  biography: ['journey', 'personality', 'turningPoints', 'era'],
  humanities: ['ideas', 'arguments', 'context', 'perspectives'],
  technology: ['examples', 'exercises', 'implementation', 'prerequisites'],
};

export const isGroup = (key: string): key is Group => Object.hasOwn(groupNames, key);

const scales = [
  { key: 'application', left: 'Теория', right: 'Практика' },
  { key: 'difficulty', left: 'Простое', right: 'Сложное' },
  { key: 'guidance', left: 'Концепции', right: 'Инструкции' },
  { key: 'illustration', left: 'Рассуждения', right: 'Примеры' },
  { key: 'focus', left: 'Стратегия', right: 'Тактика' },
] as const;

export type Ratings = Partial<Record<(typeof scales)[number]['key'], number>>;

export function readingScales(groups: Group[], axes: unknown[] | null | undefined) {
  if (!Array.isArray(axes) || !groups.some((group) => group !== 'fiction')) return [];

  return scales.filter(({ key }) => key !== 'focus' || groups.includes('business'));
}

export function scoredScales<T extends { key: string; score: number }>(
  groups: Group[],
  axes: T[] | null | undefined,
  supported: (axis: T) => boolean,
) {
  return readingScales(groups, axes).flatMap(({ key, left, right }) => {
    const axis = axes?.find(
      (item) =>
        item?.key === key &&
        Number.isInteger(item.score) &&
        item.score >= 1 &&
        item.score <= 5 &&
        supported(item),
    );

    return axis ? [{ ...axis, left, right }] : [];
  });
}

export function DnaScale({ left, right, score }: { left: string; right?: string; score: number }) {
  const label = right ? `${left} — ${right}` : left;

  return (
    <span className={styles.measure}>
      <span className={styles.summary} aria-hidden="true">
        <span>{left}</span>
        {right && <span>{right}</span>}
      </span>
      <span className={styles.scale} role="img" aria-label={`${label}, ${score} из 5`}>
        {[1, 2, 3, 4, 5].map((n) => {
          const active = right ? n === score : n <= score;

          return <span key={n} className={active ? styles.on : undefined} />;
        })}
      </span>
    </span>
  );
}

export type Feedback = {
  liked: Trait[];
  pace: 'slow' | 'steady' | 'fast' | null;
  mood: 'light' | 'sad' | 'anxious' | 'mixed' | null;
  ratings?: Ratings;
};

export type BookAnalysis = {
  viewerId: string;
  groups?: string[];
  completed: boolean;
  feedback: Feedback | null;
  match: number | null;
  styleMatch?: number | null;
  axes?: { key: string; score: number; source: 'ai' | 'readers' }[] | null;
  sharedTraits: Trait[];
  traits: { key: Trait; score: number; reason: string }[];
};

export const bookDnaUrl = (id: string) => `/api/dna/books/${id}`;

export function DnaTitle({ children }: { children: string }) {
  return (
    <h2 className={styles.title}>
      <svg
        viewBox="0 0 24 24"
        width="22"
        height="22"
        stroke="currentColor"
        strokeWidth="1.8"
        fill="none"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="M5 3c0 10 14 8 14 18M19 3c0 10-14 8-14 18M6 5h12M6 19h12M8 9h8M8 15h8" />
      </svg>
      {children}
    </h2>
  );
}

export function DnaData<T extends { traits: unknown[] }>({
  url,
  children,
}: {
  url: string;
  children: (data: T) => ReactNode;
}) {
  const [data, setData] = useState<T | null>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    instanceAxios
      .get<T>(url)
      .then(({ data }) => {
        if (active) setData(Array.isArray(data?.traits) ? data : null);
      })
      .catch(() => {
        if (active) setData(null);
      });

    return () => {
      active = false;
    };
  }, [url, attempt]);

  if (data === undefined) return <span role="status">Загрузка…</span>;
  if (!data)
    return (
      <div role="alert">
        Не удалось загрузить данные.{' '}
        <Button
          onClick={() => {
            setData(undefined);
            setAttempt((n) => n + 1);
          }}
        >
          {translate('Try again')}
        </Button>
      </div>
    );

  return children(data);
}
