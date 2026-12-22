import { Card } from 'antd';
import { ROUT_PAGE_NAME } from 'common';
import { Link } from 'react-router-dom';
import {
  bookDnaUrl,
  DnaData,
  DnaTitle,
  groupNames,
  groupTraits,
  isGroup,
  DnaScale,
  scoredScales,
  traits,
  type BookAnalysis,
} from './DnaData';
import styles from './dna.module.css';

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
}: BookAnalysis) {
  const types = groups.filter(isGroup);
  const tracks = scoredScales(types, axes, ({ source }) => source === 'ai' || source === 'readers');
  const allowed = new Set(types.flatMap((type) => groupTraits[type]));
  const valid = items.filter(
    ({ key, score }) => Number.isInteger(score) && score >= 3 && score <= 5 && allowed.delete(key),
  );
  const features = valid.filter(({ key }) => groupTraits.fiction.includes(key)).slice(0, 5);
  if (!tracks.length && (!features.length || valid.length < 3)) return null;

  const sources = ['readers', 'ai'].filter((source) => tracks.some((row) => row.source === source));
  const shared = sharedTraits.filter((key) => features.some((item) => item.key === key));

  return (
    <Card className={`page-card ${styles.panel}`}>
      <div className={styles.header}>
        <DnaTitle>ДНК книги</DnaTitle>
        <Link to={ROUT_PAGE_NAME.USER_PROFILE + '#reader-dna'}>К ДНК читателя</Link>
      </div>
      <p className={styles.muted}>{types.map((type) => groupNames[type]).join(' · ')}</p>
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
                  <DnaScale key={key} left={left} right={right} score={score} />
                ))}
            </div>
          ))}
        </section>
      )}
      {features.length > 0 && (
        <section className={styles.section}>
          <h3>Что вас ждёт без спойлеров</h3>
          <span className={styles.muted}>По описанию книги</span>
          {features.map(({ key, score, reason }) => (
            <div key={key}>
              <DnaScale left={traits[key]} score={score} />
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
