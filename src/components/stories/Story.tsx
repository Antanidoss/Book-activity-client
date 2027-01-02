import { useLayoutEffect, useRef } from 'react';
import { Button } from 'antd';
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CloseOutlined,
  LeftOutlined,
  RightOutlined,
} from '@ant-design/icons';
import dna from './dna.svg';
import star from './star.svg';
import constellation from './constellation.svg';
import peak from './peak.svg';
import moon from './moon.svg';
import quote from './quote.svg';
import styles from './Story.module.css';

export type StorySlide = { title: string; text: string; image?: string | null };
export type StoryContent = { title: string; theme: number; target: number; slides: StorySlide[] };

export const storyThemes = ['#163e81', '#aa3827', '#074f4a', '#493862'];
export const targetNames = ['Без кнопки', 'ДНК читателя', 'Мои книги', 'Библиотека', 'Лента'];
const actions = ['Готово', 'Посмотреть мою ДНК', 'Открыть мои книги', 'В библиотеку', 'В ленту'];
const artwork = [[dna, star, constellation], [peak], [moon], [quote]];

export function StoryArt({ theme, index }: { theme: number; index: number }) {
  const choices = artwork[theme];

  return <img className={styles.art} alt="" src={choices[index % choices.length]} />;
}

export function StoryCover({ story }: { story: Pick<StoryContent, 'title' | 'theme'> }) {
  return (
    <span className={styles.cover} style={{ backgroundColor: storyThemes[story.theme] }}>
      <StoryArt theme={story.theme} index={0} />
      <span aria-hidden className={styles.star}>
        ✦
      </span>
      <span
        className={styles.title}
        style={{ fontSize: story.title.length > 16 ? '11cqw' : '14cqw' }}
      >
        {story.title}
      </span>
    </span>
  );
}

type CardProps = {
  story: StoryContent | Pick<StoryContent, 'theme'>;
  index: number;
  onNext: () => void;
  onNextStory?: () => void;
  onBack?: () => void;
  onClose?: () => void;
  onRetry?: () => void;
};

export function StoryCard({
  story,
  index,
  onNext,
  onNextStory,
  onBack,
  onClose,
  onRetry,
}: CardProps) {
  const content = 'slides' in story ? story : undefined;
  const slide = content?.slides[index];
  const last = content && index === content.slides.length - 1;
  const backgroundColor = storyThemes[story.theme];
  const card = useRef<HTMLDivElement>(null);

  // Changing slides, refreshing the list or retrying can remove the focused button.
  useLayoutEffect(() => {
    if (onClose && document.activeElement === document.body) {
      card.current?.focus({ preventScroll: true });
    }
  }, [index, onClose, onNextStory, onRetry]);

  const forward = last ? onNextStory : onNext;

  return (
    <div className={styles.story} style={{ backgroundColor }} ref={card} tabIndex={-1}>
      <div className={styles.inside}>
        <div className={styles.segments} aria-hidden>
          {content ? (
            content.slides.map((_, i) => <span key={i} style={{ opacity: i > index ? 0.25 : 1 }} />)
          ) : (
            <span style={{ opacity: 0.25 }} />
          )}
        </div>
        <div className={styles.bar}>
          {index > 0 && onBack ? (
            <Button
              type="text"
              aria-label="Предыдущий слайд"
              onClick={onBack}
              icon={<ArrowLeftOutlined />}
            />
          ) : (
            <img src="/favicon.svg" alt="" style={{ width: '1em', height: '1em' }} />
          )}
          Book Activity
          <span className={styles.count}>
            {content && `${index + 1} / ${content.slides.length}`}
          </span>
          {onClose && (
            <Button
              type="text"
              aria-label="Закрыть историю"
              onClick={onClose}
              icon={<CloseOutlined />}
            />
          )}
        </div>
        <div className={styles.visual}>
          {slide?.image ? (
            <img className={styles.picture} src={slide.image} alt="" />
          ) : (
            <StoryArt theme={story.theme} index={index} />
          )}
          {index > 0 && onBack && (
            <Button
              className={styles.prev}
              aria-label="Листать назад"
              icon={<LeftOutlined />}
              onClick={onBack}
            />
          )}
          {onClose && slide && forward && (
            <Button
              className={styles.next}
              aria-label={last ? 'Следующая история' : 'Листать вперёд'}
              icon={<RightOutlined />}
              onClick={forward}
            />
          )}
        </div>
        {slide && content ? (
          <>
            <div aria-live="polite" aria-atomic="true">
              <h2>{slide.title || 'Заголовок'}</h2>
              <p>{slide.text || 'Текст слайда'}</p>
            </div>
            <Button
              className={styles.action}
              style={{ color: backgroundColor }}
              onClick={onNext}
              icon={(!last || content.target !== 0) && <ArrowRightOutlined />}
              iconPosition="end"
            >
              {last ? actions[content.target] : 'Дальше'}
            </Button>
          </>
        ) : onRetry ? (
          <>
            <h2 role="alert">Не удалось загрузить историю</h2>
            <Button className={styles.action} style={{ color: backgroundColor }} onClick={onRetry}>
              Повторить
            </Button>
          </>
        ) : (
          <div className={styles.loading} role="status" aria-label="Загрузка истории">
            <span />
            <span />
            <span />
            <span />
            <span />
            <span />
          </div>
        )}
      </div>
    </div>
  );
}
