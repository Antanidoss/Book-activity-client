import { ReadOutlined, StarFilled } from '@ant-design/icons';
import { Button, Card } from 'antd';
import { formatBookCount } from 'app/language';
import { ROUT_PAGE_NAME } from 'common';
import BookCover from 'components/common/BookCover';
import TopicTags from 'components/books/TopicTags';
import type { ProfileBook } from 'query/users/models';
import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  DnaData,
  DnaTitle,
  DnaScale,
  scoredScales,
  groupNames,
  groupTraits,
  isGroup,
  traits,
  type Group,
  type Trait,
} from './DnaData';
import styles from './dna.module.css';
import illustration from './reader.svg';

type Book = ProfileBook & { authors: string; grade: number | null };
type Preferences = {
  traits: { key: Trait; count: number; total: number; examples: Book[] }[];
};

type ReaderAxis = { key: string; score: number; total: number; examples: Book[] };

type Reader = Preferences & {
  completed: number;
  favorites: number;
  inProgress?: number;
  interests?: string[];
  sections?: (Preferences & {
    group: Group;
    axes?: ReaderAxis[];
  })[];
};

const portraits: Partial<Record<Trait, [string, string]>> = {
  characters: [
    'Исследователь характеров',
    'Вас увлекают герои, которых трудно понять с первых страниц.',
  ],
  emotion: ['Чуткий читатель', 'В любимых книгах вас особенно трогают сильные переживания героев.'],
  choices: [
    'Искатель ответов',
    'Вам интересны истории, в которых героям приходится делать непростой выбор.',
  ],
  tension: [
    'Искатель острых ощущений',
    'Вас увлекают истории, которые держат в напряжении до развязки.',
  ],
  history: [
    'Путешественник во времени',
    'Вас привлекают книги, в которых важную роль играет эпоха.',
  ],
  humor: ['Ценитель юмора', 'В любимых книгах вы часто встречаете юмор и иронию.'],
  atmosphere: [
    'Ценитель атмосферы',
    'Вам нравится погружаться в мир книги и чувствовать его настроение.',
  ],
  style: ['Ценитель слова', 'Вам особенно интересна авторская манера рассказывать историю.'],
};

function BookLink({ book }: { book: Book }) {
  return (
    <Link to={`${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${book.id}`} className={styles.example}>
      <BookCover
        className={styles.cover}
        imageDataBase64={book.imageDataBase64}
        openLibraryCoverId={book.openLibraryCoverId}
        alt=""
      />
      <div>
        <strong>{book.title}</strong>
        <div className={styles.muted}>{book.authors}</div>
      </div>
      {book.grade != null && (
        <span className={styles.grade}>
          <StarFilled aria-label="Ваша оценка" /> {book.grade.toLocaleString('ru')}
        </span>
      )}
    </Link>
  );
}

function Portrait({ reader }: { reader: Reader }) {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash === '#reader-dna') document.getElementById('reader-dna')?.scrollIntoView?.();
  }, [hash]);

  const [explain, setExplain] = useState(false);
  const { completed, favorites, inProgress = 0, sections } = reader;
  const groups = sections
    ?.filter(({ group }) => isGroup(group))
    .map(({ group, traits, axes }) => ({
      group,
      traits,
      scales: scoredScales(
        [group],
        axes,
        ({ total, examples }) => Number.isInteger(total) && total > 0 && Array.isArray(examples),
      ),
    }))
    .filter(({ group, scales }) => group === 'fiction' || scales.length);

  return (
    <Card className={`page-card ${styles.panel}`} id="reader-dna">
      <div className={styles.header}>
        <DnaTitle>ДНК читателя</DnaTitle>
        <Button
          type="link"
          aria-expanded={explain}
          aria-controls="dna-explanation"
          onClick={() => setExplain(!explain)}
        >
          Как это работает?
        </Button>
      </div>
      <p className={styles.hint} id="dna-explanation" hidden={!explain}>
        Всего прочитано книг — {completed}. Учитываем книги с вашей оценкой от 4 до 5 звёзд. Начатые
        книги учитываются с весом 50%, после завершения — 100%. Повторное чтение сохраняет полный
        вес. Каждую книгу считаем один раз. По меткам этих книг определяем ваши интересы. Вес книги
        влияет на порядок интересов и черт, на среднее значение каждой шкалы и на сходство в
        карточке книги. Для каждой шкалы и черты учитываем только книги с данными о ней. Средний
        сегмент означает баланс. Художественная черта засчитывается, если вы отметили её в своих
        впечатлениях или по описанию книги она получила 4 или 5 баллов из 5. Число книг показываем
        без поправки на вес. Личные заметки остаются приватными.
      </p>
      <div className={styles.by}>
        <ReadOutlined aria-hidden />
        {formatBookCount(favorites)} с вашей оценкой 4–5 <StarFilled aria-label="звёзд" />
      </div>

      {inProgress > 0 && (
        <p className={styles.muted}>В процессе чтения — {inProgress}. Учитываем с весом 50%.</p>
      )}

      {!!reader.interests?.length && (
        <section className={styles.section}>
          <h3>Ваши интересы</h3>
          <TopicTags tags={reader.interests} />
        </section>
      )}

      {groups?.length ? (
        groups.map((section) =>
          section.group === 'fiction' ? (
            <PreferencesSection key={section.group} section={section} favorites={favorites} />
          ) : (
            <PresentationSection
              key={section.group}
              group={section.group}
              scales={section.scales}
            />
          ),
        )
      ) : (
        <PreferencesSection section={sections ? { traits: [] } : reader} favorites={favorites} />
      )}
    </Card>
  );
}

function PresentationSection({
  group,
  scales,
}: {
  group: Group;
  scales: ReturnType<typeof scoredScales<ReaderAxis>>;
}) {
  const [selected, setSelected] = useState(0);
  const axis = scales[selected];

  return (
    <section className={styles.section} aria-label={groupNames[group]}>
      <h3 className={styles.eyebrow}>{groupNames[group]}</h3>
      <p className={styles.muted}>
        Средние значения по любимым книгам. Выберите шкалу, чтобы увидеть примеры.
      </p>
      <div className={styles.traits}>
        <div>
          {scales.map(({ key, left, right, score }, index) => (
            <button
              type="button"
              key={key}
              className={styles.pick}
              aria-pressed={selected === index}
              onClick={() => setSelected(index)}
            >
              <DnaScale left={left} right={right} score={score} />
            </button>
          ))}
        </div>
        <div className={styles.evidence} aria-live="polite">
          <h3>
            {axis.left} — {axis.right}
          </h3>
          <p className={styles.muted}>В расчёте — {formatBookCount(axis.total)}.</p>
          {axis.examples.map((book) => (
            <BookLink key={book.id} book={book} />
          ))}
        </div>
      </div>
    </section>
  );
}

function PreferencesSection({
  section,
  favorites,
}: {
  section: Preferences & { group?: Group };
  favorites: number;
}) {
  const [selected, setSelected] = useState(0);
  const { group } = section;
  const items = section.traits.filter(({ key }) => groupTraits.fiction.includes(key));
  const top = items[0];
  const trait = items[selected];
  const [title, description] =
    top?.count > 1
      ? (group && portraits[top.key]) || ['Что объединяет любимые книги']
      : [
          'Первые наблюдения',
          !favorites
            ? 'Поставьте от 4 до 5 звёзд книге, которую читаете или уже прочитали.'
            : top
              ? 'Для определения типа читателя ведущая черта должна встречаться хотя бы в двух любимых книгах этого направления.'
              : favorites === 1
                ? 'Оценка учтена. Пока недостаточно данных о книге. После прочтения можно добавить свои впечатления в разделе «Мои книги».'
                : 'Оценки учтены. Пока недостаточно данных о книгах. В разделе «Мои книги» можно добавить впечатления о прочитанном.',
        ];

  return (
    <section className={styles.section} aria-label={group && groupNames[group]}>
      {group && <h3 className={styles.eyebrow}>{groupNames[group]}</h3>}
      <div className={styles.hero}>
        <div>
          <h3>{title}</h3>
          {description && <p>{description}</p>}
        </div>
        <img src={illustration} className={styles.art} alt="" />
      </div>
      {trait && (
        <>
          <p className={styles.muted}>Выберите черту, чтобы увидеть примеры.</p>
          <div className={styles.traits}>
            <div>
              {items.map(({ key, count, total }, i) => (
                <button
                  type="button"
                  key={key}
                  className={styles.pick}
                  aria-pressed={selected === i}
                  onClick={() => setSelected(i)}
                >
                  <span className={styles.summary}>
                    {traits[key]}{' '}
                    <strong>
                      {count} из {total}
                    </strong>
                  </span>
                  <span className={styles.rail}>
                    <span style={{ width: `${(100 * count) / total}%` }} />
                  </span>
                </button>
              ))}
            </div>
            <div className={styles.evidence} aria-live="polite">
              <h3>{traits[trait.key]}</h3>
              <p className={styles.muted}>
                Число книг с этой чертой — {trait.count} из {trait.total}.
              </p>
              {trait.examples.map((book) => (
                <BookLink key={book.id} book={book} />
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default function ReaderDna() {
  return <DnaData<Reader> url="/api/dna">{(reader) => <Portrait reader={reader} />}</DnaData>;
}
