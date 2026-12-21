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

function Analysis({ groups = [], match, traits: items, sharedTraits = [] }: BookAnalysis) {
  const types = groups.filter(isGroup);
  const allowed = new Set(types.flatMap((type) => groupTraits[type]));
  const features = items
    .filter(
      ({ key, score }) =>
        Number.isInteger(score) && score >= 3 && score <= 5 && allowed.delete(key),
    )
    .slice(0, 5);
  if (features.length < 3) return null;

  const shared = sharedTraits.filter((key) => features.some((item) => item.key === key));

  return (
    <Card className={`page-card ${styles.panel}`}>
      <div className={styles.header}>
        <DnaTitle>ДНК книги</DnaTitle>
        <Link to={ROUT_PAGE_NAME.USER_PROFILE + '#reader-dna'}>К ДНК читателя</Link>
      </div>
      <p className={styles.muted}>{types.map((type) => groupNames[type]).join(' · ')}</p>
      {match != null ? (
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
      ) : (
        <p className={styles.muted}>Пока недостаточно данных для сравнения с любимыми книгами.</p>
      )}
      <div className={styles.line}>
        <div className={styles.header}>
          <h3>
            {types.length === 1 && types[0] === 'fiction'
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
    </Card>
  );
}
