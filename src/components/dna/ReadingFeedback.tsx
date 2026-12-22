import { CheckOutlined, CloseOutlined, DownOutlined, UpOutlined } from '@ant-design/icons';
import { Button, Modal, Radio } from 'antd';
import { apiErrorMessage, instanceAxios } from 'api/instanceAxios';
import { isAxiosError } from 'axios';
import { ROUT_PAGE_NAME } from 'common';
import BookCover from 'components/common/BookCover';
import type { ProfileBook } from 'query/users/models';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  bookDnaUrl,
  DnaData,
  groupNames,
  groupTraits,
  isGroup,
  readingScales,
  traits,
  type BookAnalysis,
  type Feedback,
  type Group,
  type Ratings,
} from './DnaData';
import styles from './dna.module.css';

const likedOptions = { ...traits, characters: 'Герои', emotion: 'Эмоции' };
const paceOptions = { slow: 'Медленно', steady: 'Размеренно', fast: 'Стремительно' };
const moodOptions = { light: 'Светлое', sad: 'Грустное', anxious: 'Тревожное', mixed: 'Смешанное' };

function Question<T extends string>({
  title,
  options,
  choices = Object.keys(options) as T[],
  selected,
  toggle,
  disabled,
}: {
  title: string;
  options: Record<T, string>;
  choices?: T[];
  selected: T[] | T | null;
  toggle: (key: T) => void;
  disabled: boolean;
}) {
  return (
    <div className={styles.question} role="group" aria-label={title}>
      <h3>{title}</h3>
      <div className={styles.options}>
        {choices.map((key) => (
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

function StyleQuestions({
  scales,
  ratings,
  disabled,
  onChange,
}: {
  scales: ReturnType<typeof readingScales>;
  ratings: Ratings;
  disabled: boolean;
  onChange: (ratings: Ratings) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className={styles.question}>
      <Button
        type="text"
        icon={open ? <UpOutlined aria-hidden /> : <DownOutlined aria-hidden />}
        aria-expanded={open}
        aria-controls="style-questions"
        onClick={() => setOpen(!open)}
      >
        Как подан материал?
      </Button>
      <div id="style-questions" hidden={!open}>
        <p className={styles.muted}>
          Любую шкалу можно пропустить. 1 — левый край, 3 — середина, 5 — правый. Показываем общий
          результат анонимно, когда ответят хотя бы 3 читателя.
        </p>
        {scales.map(({ key, left, right }) => {
          const label = `${left} — ${right}`;

          return (
            <div key={key} className={styles.rating}>
              <div role="radiogroup" aria-label={label}>
                <div className={styles.summary}>
                  <span>{left}</span>
                  <span>{right}</span>
                </div>
                <Radio.Group
                  block
                  name={key}
                  optionType="button"
                  buttonStyle="solid"
                  options={[1, 2, 3, 4, 5]}
                  value={ratings[key] ?? null}
                  disabled={disabled}
                  onChange={({ target }) => onChange({ ...ratings, [key]: target.value })}
                />
              </div>
              <Button
                type="text"
                aria-label={`Сбросить шкалу ${label}`}
                title="Сбросить"
                icon={<CloseOutlined aria-hidden />}
                disabled={disabled || ratings[key] == null}
                onClick={() => {
                  const next = { ...ratings };
                  delete next[key];
                  onChange(next);
                }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Survey({
  url,
  viewerId,
  groups,
  axes,
  feedback,
  onClose,
}: {
  url: string;
  viewerId: string;
  groups: Group[];
  axes: BookAnalysis['axes'];
  feedback: Feedback | null;
  onClose: () => void;
}) {
  const [answers, setAnswers] = useState<Feedback>(
    feedback ?? { liked: [], pace: null, mood: null },
  );
  const [selectedGroups, setSelectedGroups] = useState<Group[]>(() =>
    groups.length
      ? groups
      : Object.keys(groupNames)
          .filter(isGroup)
          .filter((group) => groupTraits[group].some((trait) => feedback?.liked.includes(trait))),
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');
  const scales = readingScales(groups, axes);
  const [previous, setPrevious] = useState(answers);
  const { liked, pace, mood } = answers;
  const ratings = answers.ratings ?? {};
  const ratingsChanged = scales.some(({ key }) => ratings[key] !== previous.ratings?.[key]);
  const rated = scales.some(({ key }) => ratings[key] != null);
  const onlyRatings = !liked.length && !pace && !mood;
  const removingAnswers =
    onlyRatings && rated && (previous.liked.length || previous.pace || previous.mood);
  const empty = onlyRatings && !ratingsChanged && !removingAnswers;

  const choices = selectedGroups.flatMap((group) => groupTraits[group]);
  if (groups.length && feedback) {
    for (const key of feedback.liked) {
      if (Object.hasOwn(traits, key) && !choices.includes(key)) choices.push(key);
    }
  }

  function toggleGroup(group: Group) {
    if (selectedGroups.includes(group)) {
      setSelectedGroups(selectedGroups.filter((item) => item !== group));
      setAnswers({ ...answers, liked: liked.filter((key) => !groupTraits[group].includes(key)) });
    } else {
      setSelectedGroups([...selectedGroups, group]);
    }
  }

  async function save() {
    if (empty || saving) return;
    setError('');
    setSaving(true);
    try {
      const payload: Feedback = { liked, pace, mood };
      if (ratingsChanged || removingAnswers) {
        payload.ratings = {};
        for (const { key } of scales) {
          if (ratings[key] != null) payload.ratings[key] = ratings[key];
        }
      }

      await instanceAxios.put(url + '/feedback', payload, {
        headers: { 'X-Expected-User-Id': viewerId },
      });
      setPrevious(answers);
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
            <CheckOutlined aria-hidden /> {empty && !rated ? 'Ответы удалены' : 'Ваши впечатления'}
          </h3>
          <p>
            {[
              ...liked.map((key) => likedOptions[key]),
              pace && paceOptions[pace],
              mood && moodOptions[mood],
              rated && 'Подача материала',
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
      {!groups.length && (
        <Question
          title="К каким типам относится книга?"
          options={groupNames}
          selected={selectedGroups}
          disabled={saving}
          toggle={toggleGroup}
        />
      )}
      {choices.length > 0 && (
        <Question
          title="Что понравилось больше всего?"
          choices={choices}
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
      )}
      <Question
        title="Какой у книги темп?"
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
      {scales.length > 0 && (
        <StyleQuestions
          scales={scales}
          ratings={ratings}
          disabled={saving}
          onChange={(ratings) => setAnswers({ ...answers, ratings })}
        />
      )}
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
        <DnaData<BookAnalysis> url={url + '?adaptive=true'}>
          {({ completed, feedback, viewerId, groups = ['fiction'], axes }) =>
            completed ? (
              <Survey
                groups={groups.filter(isGroup)}
                axes={axes}
                url={url}
                viewerId={viewerId}
                feedback={feedback}
                onClose={onClose}
              />
            ) : (
              <p role="alert">Оставить впечатления можно после завершения чтения.</p>
            )
          }
        </DnaData>
      </div>
    </Modal>
  );
}
