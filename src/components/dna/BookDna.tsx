import { Card } from 'antd';
import { ROUT_PAGE_NAME } from 'common';
import { Link } from 'react-router-dom';
import { bookDnaUrl, DnaData, DnaTitle, traits, type BookAnalysis } from './DnaData';
import styles from './dna.module.css';

export default function BookDna({ bookId }: { bookId: string }) {
  return (
    <Card className={`page-card ${styles.panel}`}>
      <div className={styles.header}>
        <DnaTitle>ДНК книги</DnaTitle>
        <Link to={ROUT_PAGE_NAME.USER_PROFILE + '#reader-dna'}>К ДНК читателя</Link>
      </div>
      <DnaData<BookAnalysis> url={bookDnaUrl(bookId)}>
        {({ match, traits: features, sharedTraits = [] }) =>
          features.length === 0 ? (
            <p className={styles.muted}>Для этой книги пока нет анализа.</p>
          ) : (
            <>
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
                      {sharedTraits.length > 0
                        ? `В этой книге и ваших любимых книгах есть ${sharedTraits
                            .map((key) => traits[key].toLowerCase())
                            .join(' и ')}. `
                        : 'Совпадение показывает сходство с вашими любимыми книгами. '}
                      Процент совпадения не предсказывает, какую оценку вы поставите.
                    </p>
                  </div>
                </div>
              ) : (
                <p className={styles.muted}>
                  Пока недостаточно данных для сравнения с любимыми книгами.
                </p>
              )}
              <div className={styles.line}>
                <div className={styles.header}>
                  <h3>Что вас ждёт без спойлеров</h3>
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
            </>
          )
        }
      </DnaData>
    </Card>
  );
}
