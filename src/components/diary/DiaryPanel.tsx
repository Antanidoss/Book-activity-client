import { Button, Skeleton } from 'antd';
import { translate } from 'app/language';
import { useEffect, useState } from 'react';
import { getSessionGeneration } from '../../session';
import { type Diary, getDiary } from './api';
import { useReadingTimeZone } from './ReadingTimeZone';
import Goals from './Goals';

export default function DiaryPanel({
  version,
  onLoad,
  profile,
  onGoalsSaved,
}: {
  version?: number;
  onLoad?: (diary: Diary) => void;
  profile?: boolean;
  onGoalsSaved?: () => void;
}) {
  const zone = useReadingTimeZone();
  const [diary, setDiary] = useState<Diary>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const refresh = () => setAttempt((count) => count + 1);

  useEffect(() => {
    if (zone === undefined) return;

    let active = true;
    const generation = getSessionGeneration();
    setFailed(false);
    getDiary().then(
      (data) => {
        if (!active || generation !== getSessionGeneration()) return;

        setDiary(data);
        onLoad?.(data);
      },
      () => {
        if (active) setFailed(true);
      },
    );

    return () => {
      active = false;
    };
  }, [version, attempt, onLoad, zone]);

  useEffect(() => {
    if (!profile) return;

    window.addEventListener('focus', refresh);
    window.addEventListener('reading-updated', refresh);

    return () => {
      window.removeEventListener('focus', refresh);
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
