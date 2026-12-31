import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowRightOutlined, ReadOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import styles from './GuidedTour.module.css';

type Step = {
  selector: string;
  title: string;
  text: string;
  icon?: ReactNode;
};

export default function GuidedTour({
  label,
  tour,
  close,
  scrollPage = false,
}: {
  label: string;
  tour: Step[];
  close: () => void;
  scrollPage?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const card = useRef<HTMLElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const arrow = useRef<SVGPathElement>(null);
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
      if (scrollPage) window.scrollTo({ top: scroll, behavior: 'instant' });
    };
  }, [scrollPage]);

  useLayoutEffect(() => {
    const panel = card.current!;
    const ring = spot.current!;
    const line = arrow.current!;
    const current = document.querySelector<HTMLElement>(step.selector);
    if (scrollPage && current?.dataset.tour === 'add') {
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
      if (scrollPage && target.closest('main')) {
        const room = Math.max(rect.top, height - rect.bottom);
        if (rect.top < 82 || rect.bottom > height - 78 || room < h + gap + margin) {
          const shift = index === 0 ? rect.top - 82 : rect.bottom - (height - 78);
          window.scrollBy({ top: shift, behavior: 'instant' });
          rect = target.getBoundingClientRect();
        }
      }

      const { left, top, right, bottom } = rect;
      const ringLeft = Math.max(3, left - 5);
      const ringTop = Math.max(3, top - 5);
      Object.assign(ring.style, {
        left: ringLeft + 'px',
        top: ringTop + 'px',
        width: Math.min(width - 3, right + 5) - ringLeft + 'px',
        height: Math.min(height - 3, bottom + 5) - ringTop + 'px',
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
  }, [index, step.selector, scrollPage]);

  return (
    <dialog
      ref={dialog}
      aria-label={label}
      aria-describedby="tour-heading tour-description"
      className={styles.dialog}
      onCancel={close}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') e.stopPropagation();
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
            {step.icon}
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
