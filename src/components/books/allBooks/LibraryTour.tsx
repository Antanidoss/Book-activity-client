import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowRightOutlined, ReadOutlined, SearchOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { getTourStatus, setTourStatus } from 'app/libraryTour';
import { ROUT_PAGE_NAME } from 'common';
import { userSelectors, useAppSelector } from 'store';
import styles from './LibraryTour.module.css';

const steps = [
  {
    selector: '[data-tour="search"] > :first-child',
    title: 'Найдите первую книгу',
    text: 'Введите название, имя автора, ISBN или метку. Фильтры помогут подобрать книгу по категории и рейтингу.',
  },
  {
    selector: '[data-tour="add"]',
    title: 'Добавьте книгу',
    text: 'Выберите «На бумаге», загрузите PDF или EPUB либо отметьте книгу как прочитанную.',
  },
  {
    selector: `[data-tour-nav="${ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS}"]`,
    title: 'Мои книги',
    text: 'Здесь собраны ваши книги. Продолжайте читать с нужной страницы, отмечайте прогресс и сохраняйте цитаты.',
  },
  {
    selector: `[data-tour-nav="${ROUT_PAGE_NAME.FEED}"]`,
    title: 'Лента читателей',
    text: 'Читайте посты других читателей, обсуждайте книги и делитесь своими впечатлениями.',
  },
];

export default function LibraryTour({ canAdd }: { canAdd: boolean }) {
  const user = useAppSelector(userSelectors.curUser);
  const [closed, setClosed] = useState(false);
  if (!user || closed || getTourStatus(user.id) !== 'pending') return null;

  return (
    <Guide
      canAdd={canAdd}
      close={() => {
        setTourStatus(user.id, 'seen');
        setClosed(true);
      }}
    />
  );
}

function Guide({ canAdd, close }: { canAdd: boolean; close: () => void }) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const arrow = useRef<SVGPathElement>(null);
  const tour = canAdd ? steps : steps.filter((_, i) => i !== 1);
  const step = tour[index];
  const last = index === tour.length - 1;
  const next = () => (last ? close() : setIndex(index + 1));
  const back = () => setIndex(Math.max(index - 1, 0));

  useLayoutEffect(() => {
    const node = dialog.current!;
    const scroll = window.scrollY;
    node.showModal();

    return () => {
      node.close();
      window.scrollTo({ top: scroll, behavior: 'instant' });
    };
  }, []);

  useLayoutEffect(() => {
    const panel = card.current!;
    const ring = spot.current!;
    const line = arrow.current!;
    const current = document.querySelector<HTMLElement>(step.selector);
    if (current?.dataset.tour === 'add') {
      current
        .closest('article')
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }

    const layout = () => {
      const target = document.querySelector<HTMLElement>(step.selector);
      const width = dialog.current!.clientWidth;
      const height = dialog.current!.clientHeight;
      const w = panel.offsetWidth;
      const h = panel.offsetHeight;
      const margin = 12;
      const gap = 74;
      ring.hidden = !target;
      if (!target) {
        panel.style.left = (width - w) / 2 + 'px';
        panel.style.top = (height - h) / 2 + 'px';
        line.removeAttribute('d');

        return;
      }

      let rect = target.getBoundingClientRect();
      const side = !!target.closest('aside') && rect.right + gap + w + margin <= width;
      if (target.closest('main')) {
        const room = Math.max(rect.top, height - rect.bottom);
        if (rect.top < 82 || rect.bottom > height - 78 || room < h + gap + margin) {
          const shift = index === 0 ? rect.top - 82 : rect.bottom - (height - 78);
          window.scrollBy({ top: shift, behavior: 'instant' });
          rect = target.getBoundingClientRect();
        }
      }

      const { left, top, right, bottom } = rect;
      Object.assign(ring.style, {
        left: left - 5 + 'px',
        top: top - 5 + 'px',
        width: rect.width + 10 + 'px',
        height: rect.height + 10 + 'px',
      });
      const centerX = (left + right) / 2;
      const centerY = (top + bottom) / 2;
      const above = top > height - bottom;
      const x = side
        ? right + gap
        : Math.max(margin, Math.min(centerX - w / 2, width - w - margin));
      const y = Math.max(
        margin,
        Math.min(
          side ? centerY - h / 3 : above ? top - h - gap : bottom + gap,
          height - h - margin,
        ),
      );
      panel.style.left = x + 'px';
      panel.style.top = y + 'px';
      if (side) {
        line.setAttribute(
          'd',
          `M${x - 5} ${y + h * 0.6} Q${right + 40} ${centerY} ${right + 14} ${centerY}`,
        );
      } else {
        const endX = left + rect.width * 0.45;
        const endY = above ? top - 14 : bottom + 14;
        const startX = x + w * (endX < x + w / 2 ? 0.75 : 0.25);
        const startY = above ? y + h + 5 : y - 5;
        line.setAttribute('d', `M${startX} ${startY} Q${endX} ${startY} ${endX} ${endY}`);
      }
    };

    layout();
    panel.querySelector<HTMLButtonElement>('button:last-child')?.focus({ preventScroll: true });
    const observer = new ResizeObserver(layout);
    observer.observe(panel);
    observer.observe(document.body);
    window.addEventListener('resize', layout);
    window.addEventListener('scroll', layout, true);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', layout);
      window.removeEventListener('scroll', layout, true);
    };
  }, [index, step]);

  return (
    <dialog
      ref={dialog}
      aria-label="Знакомство с Book Activity"
      aria-describedby="tour-heading tour-description"
      className={styles.dialog}
      onCancel={close}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') next();
        if (e.key === 'ArrowLeft') back();
      }}
    >
      <div className={styles.spot} ref={spot} />
      <svg aria-hidden="true" className={styles.arrow}>
        <defs>
          <marker
            id="tour-tip"
            viewBox="0 0 20 20"
            refX="17"
            refY="10"
            markerUnits="userSpaceOnUse"
            markerWidth="22"
            markerHeight="22"
            orient="auto"
          >
            <path d="M4 3L17 10L4 17" />
          </marker>
        </defs>
        <path ref={arrow} markerEnd="url(#tour-tip)" />
      </svg>
      <section ref={card} className={styles.card}>
        <div aria-live="polite" aria-atomic="true">
          <span className={styles.counter}>
            Шаг {index + 1} из {tour.length}
          </span>
          <span aria-hidden="true" className={styles.book}>
            <ReadOutlined />
            {index === 0 && <SearchOutlined />}
          </span>
          <h2 id="tour-heading">{step.title}</h2>
          <p id="tour-description">{step.text}</p>
        </div>
        <div className={styles.actions}>
          {index > 0 ? (
            <Button type="text" onClick={back}>
              Назад
            </Button>
          ) : (
            <span aria-hidden="true" className={styles.dots}>
              {tour.map((item) => (
                <i key={item.title} />
              ))}
            </span>
          )}
          {!last && (
            <Button type="text" onClick={close}>
              Пропустить
            </Button>
          )}
          <Button type="primary" onClick={next}>
            {last ? 'Готово' : 'Далее'} <ArrowRightOutlined />
          </Button>
        </div>
      </section>
    </dialog>
  );
}
