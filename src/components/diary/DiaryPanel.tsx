import { freshMs, refreshOnFocus } from 'components/common/refreshOnFocus';
import { Button, Skeleton } from 'antd';
import { translate } from 'app/language';
import { useEffect, useRef, useState } from 'react';
import { getSessionGeneration } from '../../session';
import { type Diary, getDiary } from './api';
import { useReadingTimeZone } from './ReadingTimeZone';
import Goals from './Goals';

export default function DiaryPanel({
  version,
  activeBookIds,
  pending,
  onLoad,
  profile,
  onGoalsSaved,
}: {
  version?: number;
  activeBookIds?: string[];
  pending?: boolean;
  onLoad?: (diary: Diary) => void;
  profile?: boolean;
  onGoalsSaved?: () => void;
}) {
  const zone = useReadingTimeZone();
  const nextRefresh = useRef(0);
  const query =
    activeBookIds?.length && !profile
      ? new URLSearchParams(activeBookIds.map((id) => ['activeBookIds', id])).toString()
      : 'summary=true';
  const [diary, setDiary] = useState<Diary>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const refresh = () => setAttempt((count) => count + 1);

  useEffect(() => {
    if (zone === undefined || pending) return;

    let active = true;
    const generation = getSessionGeneration();
    setFailed(false);
    nextRefresh.current = Infinity;
    getDiary(query).then(
      (data) => {
        if (!active || generation !== getSessionGeneration()) return;

        nextRefresh.current = Date.now() + freshMs;
        setDiary(data);
        onLoad?.(data);
      },
      () => {
        if (!active || generation !== getSessionGeneration()) return;
        nextRefresh.current = 0;
        setFailed(true);
      },
    );

    return () => {
      active = false;
    };
  }, [version, attempt, onLoad, zone, pending, query]);

  useEffect(() => {
    if (!profile) return;

    const stop = refreshOnFocus(() => nextRefresh.current, refresh);
    window.addEventListener('reading-updated', refresh);

    return () => {
      stop();
      window.removeEventListener('reading-updated', refresh);
    };
  }, [profile]);

  if (failed)
    return (
      <div role="alert">
        {translate('Could not load your diary.')}{' '}
        <Button onClick={refresh}>{translate('Try again')}</Button>
      </div>
    );
  if (!diary) return <Skeleton active paragraph={{ rows: 2 }} />;

  return (
    <Goals
      diary={diary}
      refresh={() => {
        refresh();
        onGoalsSaved?.();
      }}
      profile={profile}
    />
  );
}
