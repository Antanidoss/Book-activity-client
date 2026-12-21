import { CheckOutlined } from '@ant-design/icons';
import { Button, Modal } from 'antd';
import { apiErrorMessage, instanceAxios } from 'api/instanceAxios';
import { isAxiosError } from 'axios';
import { ROUT_PAGE_NAME } from 'common';
import BookCover from 'components/common/BookCover';
import type { ProfileBook } from 'query/users/models';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { bookDnaUrl, DnaData, traits, type BookAnalysis, type Feedback } from './DnaData';
import styles from './dna.module.css';

const likedOptions = { ...traits, characters: 'Герои', emotion: 'Эмоции' };
const paceOptions = { slow: 'Медленно', steady: 'Размеренно', fast: 'Стремительно' };
const moodOptions = { light: 'Светлое', sad: 'Грустное', anxious: 'Тревожное', mixed: 'Смешанное' };

function Question<T extends string>({
  title,
  options,
  selected,
  toggle,
  disabled,
}: {
  title: string;
  options: Record<T, string>;
  selected: T[] | T | null;
  toggle: (key: T) => void;
  disabled: boolean;
}) {
  return (
    <div className={styles.question} role="group" aria-label={title}>
      <h3>{title}</h3>
      <div className={styles.options}>
        {(Object.keys(options) as T[]).map((key) => (
          <Button
            key={key}
            shape="round"
            disabled={disabled}
            aria-pressed={Array.isArray(selected) ? selected.includes(key) : selected === key}
            onClick={() => toggle(key)}
          >
            {options[key]}
          </Button>
        ))}
      </div>
    </div>
  );
}

function Survey({
  url,
  viewerId,
  feedback,
  onClose,
}: {
  url: string;
  viewerId: string;
  feedback: Feedback | null;
  onClose: () => void;
}) {
  const [answers, setAnswers] = useState<Feedback>(
    feedback ?? { liked: [], pace: null, mood: null },
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const { liked, pace, mood } = answers;
  const empty = !liked.length && !pace && !mood;

  async function save() {
    if (empty || saving) return;
    setError('');
    setSaving(true);
    try {
      await instanceAxios.put(url + '/feedback', answers, {
        headers: { 'X-Expected-User-Id': viewerId },
      });
      setSaved(true);
    } catch (error) {
      if (isAxiosError(error) && error.response?.status === 403) {
        setError('Аккаунт изменился. Обновите страницу перед сохранением.');

        return;
      }

      const data = isAxiosError(error) ? error.response?.data : undefined;
      setError(
        data?.errorCode === 400
          ? 'Проверьте ответы и убедитесь, что книга прочитана.'
          : apiErrorMessage(data),
      );
    } finally {
      setSaving(false);
    }
  }

  if (saved)
    return (
      <>
        <div role="status" className={styles.line}>
          <h3>
            <CheckOutlined aria-hidden /> Ваши впечатления
          </h3>
          <p>
            {[
              ...liked.map((key) => likedOptions[key]),
              pace && paceOptions[pace],
              mood && moodOptions[mood],
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className={styles.header}>
          <Button autoFocus type="link" onClick={() => setSaved(false)}>
            Изменить ответы
          </Button>
          <Link to={ROUT_PAGE_NAME.USER_PROFILE + '#reader-dna'}>В профиль</Link>
        </div>
      </>
    );

  return (
    <div className={styles.line}>
      <h3>Что вам запомнилось?</h3>
      <p className={styles.muted}>
        Можно пропустить любой вопрос. Для портрета учитываем понравившиеся черты книг с вашей
        оценкой 4–5.
      </p>
      <Question
        title="Что понравилось больше всего?"
        options={likedOptions}
        selected={liked}
        disabled={saving}
        toggle={(key) =>
          setAnswers({
            ...answers,
            liked: liked.includes(key) ? liked.filter((k) => k !== key) : [...liked, key],
          })
        }
      />
      <Question
        title="Как развивался сюжет?"
        options={paceOptions}
        selected={pace}
        disabled={saving}
        toggle={(key) => setAnswers({ ...answers, pace: pace === key ? null : key })}
      />
      <Question
        title="Какое осталось послевкусие?"
        options={moodOptions}
        selected={mood}
        disabled={saving}
        toggle={(key) => setAnswers({ ...answers, mood: mood === key ? null : key })}
      />
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      <div className={styles.header}>
        <Button
          type="primary"
          size="large"
          aria-label="Сохранить ответы"
          aria-busy={saving}
          onClick={save}
          loading={saving}
          disabled={empty}
        >
          Сохранить ответы
        </Button>
        <Button type="link" disabled={saving} onClick={onClose}>
          Пропустить
        </Button>
      </div>
    </div>
  );
}

export default function ReadingFeedback({
  book,
  onClose,
}: {
  book: ProfileBook;
  onClose: () => void;
}) {
  const url = bookDnaUrl(book.id);

  return (
    <Modal open width={620} title="Книга прочитана" onCancel={onClose} footer={null}>
      <div className={styles.panel}>
        <div className={styles.finished}>
          <BookCover
            className={styles.cover}
            alt=""
            imageDataBase64={book.imageDataBase64}
            openLibraryCoverId={book.openLibraryCoverId}
          />
          <h2>{book.title}</h2>
        </div>
        <DnaData<BookAnalysis> url={url}>
          {({ completed, feedback, viewerId }) =>
            completed ? (
              <Survey url={url} viewerId={viewerId} feedback={feedback} onClose={onClose} />
            ) : (
              <p role="alert">Оставить впечатления можно после завершения чтения.</p>
            )
          }
        </DnaData>
      </div>
    </Modal>
  );
}
