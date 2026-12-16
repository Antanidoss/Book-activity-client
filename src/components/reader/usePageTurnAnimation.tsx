import { Checkbox } from 'antd';
import { translate } from 'app/language';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { readSetting, writeSetting } from './readerSettings';

const key = 'reader-page-turn-animation';

export function usePageTurnAnimation(scroll: boolean) {
  const [enabled, setEnabled] = useState(() => readSetting(key) !== 'false');
  const pending = useRef<{ direction: 'next' | 'previous' }>();
  const active = useRef<Animation>();

  useEffect(() => {
    return () => {
      pending.current = undefined;
      active.current?.cancel();
    };
  }, [enabled, scroll]);

  const prepare = (direction: 'next' | 'previous') => {
    const turn = { direction };
    pending.current = enabled && !scroll ? turn : undefined;

    // A turn at the edge of the book can finish without moving the page.
    return () => {
      if (pending.current === turn) pending.current = undefined;
    };
  };

  const play = useCallback((element: HTMLElement | null) => {
    const direction = pending.current?.direction;
    pending.current = undefined;
    if (
      !direction ||
      !element?.animate ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    )
      return;

    active.current?.cancel();
    active.current = element.animate(
      [
        {
          transform: direction === 'next' ? 'translateX(36px)' : 'translateX(-36px)',
          opacity: 0.45,
        },
        { transform: 'translateX(0)', opacity: 1 },
      ],
      { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
    );
  }, []);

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

  return { prepare, play, setting };
}
