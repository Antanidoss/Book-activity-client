import { ReadOutlined, RightOutlined, StarFilled } from '@ant-design/icons';
import { Button, Card } from 'antd';
import { formatBookCount } from 'app/language';
import { ROUT_PAGE_NAME } from 'common';
import BookCover from 'components/common/BookCover';
import type { ProfileBook } from 'query/users/models';
import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { DnaData, DnaTitle, traits, type Trait } from './DnaData';
import styles from './dna.module.css';
import illustration from './reader.svg';

type Book = ProfileBook & { authors: string; grade: number | null; match: number | null };
type Reader = {
  completed: number;
  favorites: number;
  traits: { key: Trait; count: number; total: number; examples: Book[] }[];
  recommendation: Book | null;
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
};

function BookLink({ book, recommended = false }: { book: Book; recommended?: boolean }) {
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
        {recommended && <div className={styles.eyebrow}>Вам может понравиться</div>}
        <strong>{book.title}</strong>
        <div className={styles.muted}>{book.authors}</div>
        {recommended && book.match != null && (
          <div>Сходство с любимыми книгами — {book.match}%</div>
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
  const [selected, setSelected] = useState(0);
  const { completed, favorites, traits: items, recommendation } = reader;
  const top = items[0];
  const trait = items[selected];
  const [title, description] =
    top?.count > 1
      ? portraits[top.key]
      : [
          'Первые наблюдения',
          !favorites
            ? 'Прочитайте книгу и поставьте ей 4 или 5 звёзд, чтобы начать собирать читательский портрет.'
            : 'Пока мало данных для портрета. В разделе «Мои книги» отметьте, что понравилось в прочитанных книгах с оценкой 4–5.',
        ];

  return (
    <>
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
          Всего прочитано книг — {completed}. Учитываем только книги с вашей оценкой от 4 до 5
          звёзд. Черта засчитывается, если вы отметили её в своих впечатлениях или ИИ оценил её
          выраженность по описанию книги на 4 или 5 из 5. Книги без данных об этой черте в её
          подсчёт не входят. Личные заметки остаются приватными.
        </p>
        <div className={styles.hero}>
          <div>
            <h3>{title}</h3>
            <p>{description}</p>
            <div className={styles.by}>
              <ReadOutlined aria-hidden />
              {formatBookCount(favorites)} с вашей оценкой 4–5 <StarFilled aria-label="звёзд" />
            </div>
          </div>
          <img src={illustration} className={styles.art} alt="" />
        </div>
        {trait && (
          <>
            <div className={styles.line}>
              <h3>Что объединяет любимые книги</h3>
              <p className={styles.muted}>Выберите черту, чтобы увидеть примеры.</p>
            </div>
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
      </Card>
      {recommendation && (
        <Card className={`page-card ${styles.panel}`}>
          <BookLink book={recommendation} recommended />
        </Card>
      )}
    </>
  );
}

export default function ReaderDna() {
  return <DnaData<Reader> url="/api/dna">{(reader) => <Portrait reader={reader} />}</DnaData>;
}
