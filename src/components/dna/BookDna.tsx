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

  const shared = sharedTraits.filter((key) => features.some((item) => item.key === key));

  return (
    <Card className={`page-card ${styles.panel}`}>
      <div className={styles.header}>
        <DnaTitle>ДНК книги</DnaTitle>
        <Link to={ROUT_PAGE_NAME.USER_PROFILE + '#reader-dna'}>К ДНК читателя</Link>
      </div>
      <p className={styles.muted}>{types.map((type) => groupNames[type]).join(' · ')}</p>
      {experience && (
        <>
          {chips.length > 0 && (
            <div className={styles.formats}>
              {chips.map((chip) => (
                <Tag key={chip} bordered={false}>
                  {chip}
                </Tag>
              ))}
            </div>
          )}
          {['readers', 'ai'].map((source) => {
            const rows = tracks.filter((track) => track.source === source);
            if (!rows.length) return null;

            return (
              <section key={source} className={styles.section}>
                <h3 className={styles.source}>
                  {source === 'ai' ? 'ИИ по описанию книги' : 'От 3 читателей · анонимно'}
                </h3>
                {rows.map(({ key, left, right, score }) => (
                  <div key={key} className={styles.axis}>
                    <div className={styles.summary}>
                      <span>{left}</span>
                      <span>{right}</span>
                    </div>
                    <div
                      className={styles.track}
                      role="img"
                      aria-label={`${left} — ${right}, ${score} из 5`}
                    >
                      <span style={{ left: `${(score - 1) * 25}%` }} />
                    </div>
                  </div>
                ))}
              </section>
            );
          })}
          {(match != null || styleMatch != null) && (
            <div className={styles.matches}>
              <strong>Сходство с любимыми книгами</strong>
              {styleMatch != null && <span>По подаче — {styleMatch}%</span>}
              {match != null && <span>По чертам — {match}%</span>}
            </div>
          )}
        </>
      )}
      {!experience && match != null && (
        <div className={styles.match}>
          <div
            className={styles.score}
            style={{
              background: `conic-gradient(var(--accent) ${match}%, var(--track) 0)`,
            }}
          >
            <strong>{match}%</strong>
          </div>
          <div>
            <h3>Совпадение с вашим вкусом</h3>
            <p>
              {shared.length > 0
                ? `В этой книге и ваших любимых книгах есть ${shared
                    .map((key) => traits[key].toLowerCase())
                    .join(' и ')}. `
                : 'Совпадение показывает сходство с вашими любимыми книгами. '}
              Процент совпадения не предсказывает, какую оценку вы поставите.
            </p>
          </div>
        </div>
      )}
      {features.length > 0 && (
        <div className={styles.line}>
          <div className={styles.header}>
            <h3>
              {experience || (types.length === 1 && types[0] === 'fiction')
                ? 'Что вас ждёт без спойлеров'
                : 'Особенности книги'}
            </h3>
            <span className={styles.muted}>По описанию · ИИ</span>
          </div>
          {features.map(({ key, score, reason }) => (
            <div key={key} className={styles.feature}>
              <div>
                <strong>{traits[key]}</strong>
                <div className={styles.scale} role="img" aria-label={`${score} из 5`}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <span key={n} className={n <= score ? styles.on : undefined} />
                  ))}
                </div>
              </div>
              <span>{reason}</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
