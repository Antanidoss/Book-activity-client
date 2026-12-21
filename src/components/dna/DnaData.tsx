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
};

export type Trait = keyof typeof traits;

export type Feedback = {
  liked: Trait[];
  pace: 'slow' | 'steady' | 'fast' | null;
  mood: 'light' | 'sad' | 'anxious' | 'mixed' | null;
};

export type BookAnalysis = {
  viewerId: string;
  completed: boolean;
  feedback: Feedback | null;
  match: number | null;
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
