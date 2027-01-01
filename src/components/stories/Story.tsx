import { Button } from 'antd';
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CloseOutlined,
  ReadOutlined,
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
  story: StoryContent;
  index: number;
  onNext?: () => void;
  onBack?: () => void;
  onClose?: () => void;
};

export function StoryCard({ story, index, onNext, onBack, onClose }: CardProps) {
  const slide = story.slides[index];
  const last = index === story.slides.length - 1;
  const backgroundColor = storyThemes[story.theme];

  return (
    <div className={styles.story} style={{ backgroundColor }}>
      <div className={styles.inside}>
        <div className={styles.segments} aria-hidden>
          {story.slides.map((_, i) => (
            <span key={i} style={{ opacity: i > index ? 0.25 : 1 }} />
          ))}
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
            <ReadOutlined />
          )}
          Book Activity
          <span className={styles.count}>
            {index + 1} / {story.slides.length}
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
        {slide.image ? (
          <img className={styles.picture} src={slide.image} alt="" />
        ) : (
          <StoryArt theme={story.theme} index={index} />
        )}
        <div aria-live="polite" aria-atomic="true">
          <h2>{slide.title || 'Заголовок'}</h2>
          <p>{slide.text || 'Текст слайда'}</p>
        </div>
        <Button
          className={styles.action}
          style={{ color: backgroundColor }}
          onClick={onNext}
          icon={(!last || story.target !== 0) && <ArrowRightOutlined />}
          iconPosition="end"
        >
          {last ? actions[story.target] : 'Дальше'}
        </Button>
      </div>
    </div>
  );
}
