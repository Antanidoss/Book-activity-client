import { ReadOutlined, RightOutlined, StarFilled } from '@ant-design/icons';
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
  groupNames,
  groupTraits,
  isGroup,
  traits,
  type Group,
  type Trait,
} from './DnaData';
import styles from './dna.module.css';
import illustration from './reader.svg';

type Book = ProfileBook & { authors: string; grade: number | null; match: number | null };
type Preferences = {
  traits: { key: Trait; count: number; total: number; examples: Book[] }[];
  recommendation: Book | null;
};

type Reader = Preferences & {
  completed: number;
  favorites: number;
  inProgress?: number;
  interests?: string[];
  styleRecommendation?: Book | null;
  sections?: (Preferences & { group: Group })[];
};

const portraits: Record<Trait, [string, string]> = {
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
  practice: ['Практик', 'Вы цените советы, которые можно сразу применить в работе или в жизни.'],
  cases: ['Аналитик', 'Вам интересно разбирать реальные ситуации и решения других людей.'],
  methods: ['Исследователь методов', 'Вам нравится знакомиться с разными способами решения задач.'],
  strategy: ['Стратег', 'Вас интересует, как выбрать направление и продумать действия наперёд.'],
  psychology: ['Знаток общения', 'Вы любите разбираться в том, как люди понимают друг друга.'],
  steps: ['Ценитель инструкций', 'Вам близки книги, которые ведут от первого шага до результата.'],
  depth: ['Вдумчивый читатель', 'Вам нравится углубляться в тему и разбираться в деталях.'],
  clarity: ['Ценитель ясности', 'Вы цените авторов, которые понятно объясняют сложные явления.'],
  research: [
    'Исследователь',
    'Вам интересно, как учёные ставят эксперименты и проверяют гипотезы.',
  ],
  discoveries: ['Первооткрыватель', 'Вас увлекают открытия, которые меняют представление о мире.'],
  evidence: ['Скептик', 'Для вас важно, какими данными автор подкрепляет выводы.'],
  journey: [
    'Исследователь судеб',
    'Вас увлекает путь человека от первых увлечений до главных достижений.',
  ],
  personality: [
    'Знаток характеров',
    'Вам интересно, что движет человеком и как формируется его характер.',
  ],
  turningPoints: [
    'Исследователь перемен',
    'Вас привлекают моменты, которые меняют ход жизни человека.',
  ],
  era: ['Знаток эпох', 'Вам нравится узнавать эпоху через судьбы людей.'],
  ideas: ['Искатель идей', 'Вас привлекают идеи, которые помогают по-новому взглянуть на мир.'],
  arguments: [
    'Ценитель аргументов',
    'Вам интересно проследить, как автор обосновывает свою позицию.',
  ],
  context: [
    'Исследователь связей',
    'Вам важно понимать, как обстоятельства влияют на события и идеи.',
  ],
  perspectives: ['Любитель дискуссий', 'Вам нравится сравнивать разные взгляды на один вопрос.'],
  examples: ['Ценитель примеров', 'Вы предпочитаете разбираться в новом на конкретных примерах.'],
  exercises: ['Любитель задач', 'Вам нравится закреплять знания с помощью упражнений.'],
  implementation: ['Создатель', 'Вас интересует, как воплотить идею в работающем проекте.'],
  prerequisites: [
    'Ценитель основ',
    'Вы цените книги, которые объясняют, что нужно знать для освоения темы.',
  ],
};

function BookLink({ book, recommended }: { book: Book; recommended?: 'traits' | 'style' }) {
  const byStyle = recommended === 'style';

  return (
    <Link
      to={`${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${book.id}`}
      className={recommended ? styles.recommendation : styles.example}
    >
      <BookCover
        className={styles.cover}
        imageDataBase64={book.imageDataBase64}
        openLibraryCoverId={book.openLibraryCoverId}
        alt=""
      />
      <div>
        {recommended && (
          <div className={styles.eyebrow}>
            {byStyle ? 'Похожая подача · нон-фикшн' : 'Вам может понравиться'}
          </div>
        )}
        <strong>{book.title}</strong>
        <div className={styles.muted}>{book.authors}</div>
        {recommended && book.match != null && (
          <div>
            {byStyle ? 'Совпадение по подаче' : 'Сходство с любимыми книгами'} — {book.match}%
          </div>
        )}
      </div>
      {recommended ? (
        <RightOutlined aria-hidden />
      ) : (
        book.grade != null && (
          <span className={styles.grade}>
            <StarFilled aria-label="Ваша оценка" /> {book.grade.toLocaleString('ru')}
          </span>
        )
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
  const groups: (Preferences & { group?: Group })[] = sections?.filter(({ group }) =>
    isGroup(group),
  ) ?? [reader];
  if (!groups.length && !reader.styleRecommendation)
    groups.push({ traits: [], recommendation: null });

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
        влияет на порядок интересов и черт, сходство и рекомендации. Черта засчитывается, если вы
        отметили её в своих впечатлениях или ИИ оценил её выраженность по описанию книги на 4 или 5
        из 5. Книги без данных об этой черте в её подсчёт не входят. Личные заметки остаются
        приватными.
        {reader.styleRecommendation &&
          ' Для нон-фикшна отдельно сравниваем подачу с вашими любимыми книгами, даже если темы разные.'}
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

      {reader.styleRecommendation && (
        <BookLink book={reader.styleRecommendation} recommended="style" />
      )}

      {groups.map((section, index) => (
        <PreferencesSection
          key={section.group ?? 'overview'}
          section={section}
          first={index === 0}
          favorites={favorites}
        />
      ))}
    </Card>
  );
}

function PreferencesSection({
  section,
  first,
  favorites,
}: {
  section: Preferences & { group?: Group };
  first: boolean;
  favorites: number;
}) {
  const [selected, setSelected] = useState(0);
  const { group, recommendation } = section;
  const items = section.traits.filter(({ key }) =>
    group ? groupTraits[group].includes(key) : Object.hasOwn(traits, key),
  );
  const top = items[0];
  const trait = items[selected];
  const [title, description] =
    top?.count > 1
      ? group
        ? portraits[top.key]
        : ['Что объединяет любимые книги']
      : [
          'Первые наблюдения',
          !favorites
            ? 'Поставьте от 4 до 5 звёзд книге, которую читаете или уже прочитали.'
            : top
              ? 'Для определения типа читателя ведущая черта должна встречаться хотя бы в двух любимых книгах этого направления.'
              : favorites === 1
                ? 'Оценка учтена. Пока недостаточно данных о чертах книги. После прочтения можно добавить свои впечатления в разделе «Мои книги».'
                : 'Оценки учтены. Пока недостаточно данных о чертах книг. В разделе «Мои книги» можно добавить впечатления о прочитанном.',
        ];

  return (
    <section className={styles.section} aria-label={group && groupNames[group]}>
      {group && <h3 className={styles.eyebrow}>{groupNames[group]}</h3>}
      <div className={styles.hero}>
        <div>
          <h3>{title}</h3>
          {description && <p>{description}</p>}
        </div>
        {first && <img src={illustration} className={styles.art} alt="" />}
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
      {recommendation && <BookLink book={recommendation} recommended="traits" />}
    </section>
  );
}

export default function ReaderDna() {
  return <DnaData<Reader> url="/api/dna">{(reader) => <Portrait reader={reader} />}</DnaData>;
}
