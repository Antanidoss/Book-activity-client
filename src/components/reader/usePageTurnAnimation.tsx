import { Checkbox } from 'antd';
import { translate } from 'app/language';
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { readSetting, writeSetting } from './readerSettings';

const key = 'reader-page-turn-animation';

export type PageSwipe = {
  move: (dx: number) => boolean;
  commit: (velocity: number) => 'next' | 'previous' | undefined;
  cancel: () => void;
};

type Motion = {
  elements: HTMLElement[];
  width: number;
  epub: HTMLElement | null;
  rtl: boolean;
  page: number;
  min: number;
  max: number;
  offset: number;
  speed: number;
};

const translateX = (x: number) => `translateX(${x}px)`;

export function usePageTurnAnimation(scroll: boolean, swipe?: React.Ref<PageSwipe>) {
  const [enabled, setEnabled] = useState(() => readSetting(key) !== 'false');
  const view = useRef<HTMLDivElement>(null);
  const [preview, setPreview] = useState<number>();
  const drag = useRef<Motion>();
  const pending = useRef<{ direction: 'next' | 'previous'; motion: Motion }>();
  const active = useRef<Animation[]>([]);

  const clear = useCallback(() => {
    pending.current = undefined;
    drag.current?.elements.forEach((element) => element.style.removeProperty('transform'));
    drag.current = undefined;
    active.current.forEach((animation) => {
      animation.onfinish = null;
      animation.cancel();
    });
    active.current = [];
    setPreview(undefined);
  }, []);

  useEffect(() => clear, [enabled, scroll, clear]);

  const begin = () => {
    if (drag.current && !pending.current) return drag.current;
    const root = view.current;
    if (
      !enabled ||
      scroll ||
      !root?.animate ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    )
      return;

    clear();
    // EPUB.js measures .epub-view to save the reading position. Move its contents only.
    const elements = Array.from(
      root.querySelectorAll<HTMLElement>(
        '.reader-pdf-pages, .epub-view > iframe, .epub-view > svg',
      ),
    );
    const width = root.clientWidth;
    if (!elements.length || !width) return;

    // Measure before transforming the frames, which can temporarily extend scrollWidth.
    const epub = root.querySelector<HTMLElement>('.epub-container');
    const rtl = epub?.style.direction === 'rtl';
    const page = Number(
      root.querySelector<HTMLElement>('[data-reader-page]')?.dataset.readerPage ?? 0,
    );
    const next = epub
      ? Math.abs(epub.scrollLeft) + epub.clientWidth < epub.scrollWidth - 1
      : document.querySelector('[data-reader-turn="next"]:enabled');
    const previous = epub
      ? Math.abs(epub.scrollLeft) > 1
      : document.querySelector('[data-reader-turn="previous"]:enabled');

    return {
      elements,
      width,
      page,
      epub,
      rtl,
      min: (rtl ? previous : next) ? -width : 0,
      max: (rtl ? next : previous) ? width : 0,
      offset: 0,
      speed: 0,
    };
  };

  const settle = useCallback(
    (motion: Motion, offset: number) => {
      if (!offset) return clear();
      drag.current = undefined;
      const duration = Math.max(
        90,
        Math.min(320, Math.abs(offset) / Math.max(motion.width / 320, motion.speed)),
      );
      active.current = motion.elements.map((element) => {
        element.style.removeProperty('transform');

        return element.animate([{ transform: translateX(offset) }, { transform: translateX(0) }], {
          duration,
          easing: 'ease-out',
        });
      });
      active.current[0].onfinish = clear;
    },
    [clear],
  );

  useImperativeHandle(swipe, () => ({
    move(dx) {
      const motion = begin();
      if (!motion) return false;
      drag.current = motion;
      const offset = Math.max(motion.min, Math.min(dx, motion.max));
      if (motion.page && Math.sign(offset) !== Math.sign(motion.offset))
        setPreview(offset ? motion.page - Math.sign(offset) : undefined);
      motion.offset = offset;
      motion.elements.forEach((element) => {
        element.style.transform = translateX(motion.offset);
      });

      return true;
    },
    commit(velocity) {
      const motion = drag.current;
      if (!motion) return;
      const distance = Math.abs(motion.offset);
      const speed = velocity * Math.sign(motion.offset);
      const flick = speed > 0.45;
      const pulledBack = speed < -0.35;
      if (distance >= 24 && (flick || (!pulledBack && distance >= motion.width * 0.3))) {
        motion.speed = Math.max(0, speed);
        const forward = motion.rtl ? motion.offset > 0 : motion.offset < 0;

        return forward ? 'next' : 'previous';
      }

      settle(motion, motion.offset);
    },
    cancel() {
      if (drag.current) settle(drag.current, drag.current.offset);
    },
  }));

  const turnEpub = (direction: 'next' | 'previous') => {
    const motion = begin();
    if (!motion?.epub) return false;

    // Waiting for the scroll event would paint one frame with both offsets applied.
    const { epub, rtl, offset } = motion;
    const start = epub.scrollLeft;
    const step = rtl ? -epub.clientWidth : epub.clientWidth;
    epub.scrollLeft = start + (direction === 'next' ? step : -step);
    const moved = epub.scrollLeft - start;
    settle(motion, offset + moved);

    return moved !== 0;
  };

  const prepare = (direction: 'next' | 'previous', previousPage?: number) => {
    const motion = begin();
    if (motion && previousPage) setPreview(previousPage);
    pending.current = motion && { direction, motion };
  };

  const play = useCallback(() => {
    const turn = pending.current;
    if (!turn) return;
    pending.current = undefined;
    const { direction, motion } = turn;
    settle(motion, motion.offset + (direction === 'next' ? motion.width : -motion.width));
  }, [settle]);

  const setting = (
    <Checkbox
      checked={enabled}
      disabled={scroll}
      onChange={({ target }) => {
        setEnabled(target.checked);
        writeSetting(key, String(target.checked));
      }}
    >
      {translate('Page turn animation')}
    </Checkbox>
  );

  return { turnEpub, prepare, play, setting, view, preview, clear };
}
