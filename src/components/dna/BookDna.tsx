import { Card, Tag } from 'antd';
import { ROUT_PAGE_NAME } from 'common';
import { Link } from 'react-router-dom';
import {
  bookDnaUrl,
  DnaData,
  DnaTitle,
  groupNames,
  groupTraits,
  isGroup,
  readingScales,
  traits,
  type BookAnalysis,
} from './DnaData';
import styles from './dna.module.css';

const formatNames = new Map([
  ['applied', 'Прикладная'],
  ['beginner', 'Для начинающих'],
  ['dialogues', 'Примеры диалогов'],
  ['work', 'Для работы'],
  ['exercises', 'Упражнения'],
  ['cases', 'Разбор кейсов'],
  ['checklists', 'Чек-листы'],
  ['diagrams', 'Схемы'],
]);

export default function BookDna({ bookId }: { bookId: string }) {
  return (
    <DnaData<BookAnalysis> url={bookDnaUrl(bookId) + '?adaptive=true'}>
      {(data) => <Analysis {...data} />}
    </DnaData>
  );
}

function BookScale({ left, right, score }: { left: string; right?: string; score: number }) {
  const label = right ? `${left} — ${right}` : left;

  return (
    <div className={styles.measure}>
      <div className={styles.summary} aria-hidden="true">
        <span>{left}</span>
        {right && <span>{right}</span>}
      </div>
      <div className={styles.scale} role="img" aria-label={`${label}, ${score} из 5`}>
        {[1, 2, 3, 4, 5].map((n) => {
          const active = right ? n === score : n <= score;

          return <span key={n} className={active ? styles.on : undefined} />;
        })}
      </div>
    </div>
  );
}

function Analysis({
  groups = [],
  match,
  styleMatch,
  traits: items,
  sharedTraits = [],
  axes,
  formats,
}: BookAnalysis) {
  const types = groups.filter(isGroup);
  const scales = readingScales(types, axes);
  const tracks = scales.flatMap(({ key, left, right }) => {
    const axis = axes?.find(
      (item) =>
        item?.key === key &&
        Number.isInteger(item.score) &&
        item.score >= 1 &&
        item.score <= 5 &&
        (item.source === 'ai' || item.source === 'readers'),
    );

    return axis ? [{ ...axis, left, right }] : [];
  });
  const chips =
    scales.length > 0 && Array.isArray(formats)
      ? [...new Set(formats)].map((key) => formatNames.get(key)).filter(Boolean)
      : [];
  const experience = tracks.length > 0 || chips.length > 0;
  const allowed = new Set(types.flatMap((type) => groupTraits[type]));
  const valid = items
    .filter(
      ({ key, score }) =>
        Number.isInteger(score) && score >= 3 && score <= 5 && allowed.delete(key),
    )
    .slice(0, 5);
  const features = experience
    ? valid.filter(({ key }) => groupTraits.fiction.includes(key))
    : valid;
  if (!experience && valid.length < 3) return null;

  const sources = ['readers', 'ai'].filter((source) => tracks.some((row) => row.source === source));
  const shared = sharedTraits.filter((key) => features.some((item) => item.key === key));

  return (
    <Card className={`page-card ${styles.panel}`}>
      <div className={styles.header}>
        <DnaTitle>ДНК книги</DnaTitle>
        <Link to={ROUT_PAGE_NAME.USER_PROFILE + '#reader-dna'}>К ДНК читателя</Link>
      </div>
      <p className={styles.muted}>{types.map((type) => groupNames[type]).join(' · ')}</p>
      {chips.length > 0 && (
        <div className={styles.formats}>
          {chips.map((chip) => (
            <Tag key={chip} bordered={false}>
              {chip}
            </Tag>
          ))}
        </div>
      )}
      {tracks.length > 0 && (
        <section className={styles.section}>
          <h3>Подача материала</h3>
          {sources.map((source) => (
            <div key={source} className={styles.source}>
              <span className={styles.muted}>
                {source === 'ai' ? 'По описанию книги' : 'От 3 читателей · анонимно'}
              </span>
              {tracks
                .filter((row) => row.source === source)
                .map(({ key, left, right, score }) => (
                  <BookScale key={key} left={left} right={right} score={score} />
                ))}
            </div>
          ))}
        </section>
      )}
      {features.length > 0 && (
        <section className={styles.section}>
          <h3>
            {experience || (types.length === 1 && types[0] === 'fiction')
              ? 'Что вас ждёт без спойлеров'
              : 'Особенности книги'}
          </h3>
          <span className={styles.muted}>По описанию книги</span>
          {features.map(({ key, score, reason }) => (
            <div key={key}>
              <BookScale left={traits[key]} score={score} />
              <p className={styles.muted}>{reason}</p>
            </div>
          ))}
        </section>
      )}
      {(match != null || styleMatch != null) && (
        <div className={styles.matches}>
          <strong>Сходство с любимыми книгами</strong>
          {styleMatch != null && <span>По подаче — {styleMatch}%</span>}
          {match != null && <span>По чертам — {match}%</span>}
          {match != null && shared.length > 0 && (
            <span className={styles.shared}>
              В этой книге и ваших любимых книгах есть{' '}
              {shared.map((key) => traits[key].toLowerCase()).join(' и ')}.
            </span>
          )}
          <span className={styles.muted}>
            Процент совпадения не предсказывает, какую оценку вы поставите.
          </span>
        </div>
      )}
    </Card>
  );
}
