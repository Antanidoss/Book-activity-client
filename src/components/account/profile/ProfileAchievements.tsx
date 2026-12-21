import { RightOutlined } from '@ant-design/icons';
import { Button, Modal } from 'antd';
import { achievementsApi, ProfileAchievementsData } from 'api/achievements';
import { translate } from 'app/language';
import catalogue from '../../../data/achievements.json';
import { useEffect, useState } from 'react';
import { useReadingTimeZone } from 'components/diary/ReadingTimeZone';
import { getSessionGeneration } from '../../../session';
import styles from './achievements.module.css';

const featureLimit = 4;
type Badge = (typeof catalogue)[number];
const badgesById = new Map(catalogue.map((badge) => [badge.id, badge]));

function BadgeImage({ badge, size }: { badge: Badge; size: number }) {
  return (
    <img src={`/achievements/${badge.id}.webp`} alt="" width={size} height={size} loading="lazy" />
  );
}

function Collection({
  earned,
  isOwner,
  draft,
  setDraft,
  saving,
}: {
  earned: Badge[];
  isOwner: boolean;
  draft?: string[];
  setDraft: (ids: string[]) => void;
  saving: boolean;
}) {
  const [goals, setGoals] = useState(isOwner && earned.length === 0);
  const earnedIds = new Set(earned.map(({ id }) => id));
  const showGoals = !draft && isOwner && goals;
  const visible = showGoals ? catalogue.filter(({ id }) => !earnedIds.has(id)) : earned;

  return (
    <>
      {draft ? (
        <>
          <p>{translate('Select up to four badges in the order you want them to appear.')}</p>
          <ol className={styles.preview} aria-label={translate('Featured badges')}>
            {draft.map((id) => {
              const badge = badgesById.get(id)!;

              return (
                <li key={id}>
                  <button
                    type="button"
                    className={styles.badge}
                    aria-label={`${translate('Remove from profile')} · ${badge.title}`}
                    title={`${translate('Remove from profile')} · ${badge.title}`}
                    disabled={saving}
                    onClick={() => setDraft(draft.filter((selected) => selected !== id))}
                  >
                    <BadgeImage badge={badge} size={44} />
                    <span aria-hidden="true" className={styles.removeMark}>
                      ×
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </>
      ) : (
        isOwner && (
          <div className={styles.filters} role="group" aria-label={translate('Achievements')}>
            <button type="button" aria-pressed={!goals} onClick={() => setGoals(false)}>
              {translate('Earned')} · {earned.length}
            </button>
            <button type="button" aria-pressed={goals} onClick={() => setGoals(true)}>
              {translate('Not earned')} · {catalogue.length - earned.length}
            </button>
          </div>
        )
      )}
      {visible.length === 0 && (
        <p>{translate(showGoals ? 'All badges earned.' : 'No badges earned yet.')}</p>
      )}
      <ul className={styles.list}>
        {visible.map((badge) => {
          const position = draft?.indexOf(badge.id) ?? -1;
          const content = (
            <>
              <BadgeImage badge={badge} size={60} />
              <span className={styles.copy}>
                <strong>{badge.title}</strong>
                <span id={`condition-${badge.id}`}>{badge.description}</span>
              </span>
            </>
          );

          return (
            <li key={badge.id}>
              {draft ? (
                <button
                  type="button"
                  className={styles.choice}
                  aria-label={badge.title}
                  aria-describedby={`condition-${badge.id}`}
                  aria-pressed={position >= 0}
                  disabled={saving || (position < 0 && draft.length >= featureLimit)}
                  onClick={() =>
                    setDraft(
                      position < 0 ? [...draft, badge.id] : draft.filter((id) => id !== badge.id),
                    )
                  }
                >
                  {content}
                  <span aria-hidden="true" className={styles.position}>
                    {position < 0 ? '+' : position + 1}
                  </span>
                </button>
              ) : (
                <div className={showGoals ? styles.goal : styles.entry}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function ProfileAchievements({
  userId,
  isOwner,
}: {
  userId: string;
  isOwner: boolean;
}) {
  const zone = useReadingTimeZone(isOwner);
  const [data, setData] = useState<ProfileAchievementsData>();
  const [loadError, setLoadError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState<Badge | 'collection' | 'edit'>();
  const [draft, setDraft] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    if (zone === undefined) return;

    let active = true;
    setLoadError(false);
    achievementsApi.get(userId).then(
      (result) => {
        if (active) setData(result);
      },
      () => {
        if (active) setLoadError(true);
      },
    );

    return () => {
      active = false;
    };
  }, [userId, attempt, zone]);

  useEffect(() => {
    if (!isOwner) return;
    const refresh = () => setAttempt((n) => n + 1);
    window.addEventListener('reading-updated', refresh);

    return () => window.removeEventListener('reading-updated', refresh);
  }, [isOwner]);

  const earnedIds = new Set(data?.earnedIds);
  const featured = (data?.featuredIds ?? [])
    .flatMap((id) => {
      const badge = badgesById.get(id);

      return badge && earnedIds.has(id) ? [badge] : [];
    })
    .slice(0, featureLimit);
  const featuredIds = new Set(featured.map(({ id }) => id));
  const earned = [
    ...featured,
    ...catalogue.filter(({ id }) => earnedIds.has(id) && !featuredIds.has(id)),
  ];
  const overflow = earned.length - featured.length;
  const detail = typeof view === 'object' ? view : undefined;
  const editing = view === 'edit' && isOwner;
  const openCollection = () => setView('collection');
  const save = async () => {
    if (!editing || saving) return;
    const generation = getSessionGeneration();
    setSaving(true);
    setSaveError(false);
    try {
      const updated = await achievementsApi.setFeatured(draft);
      if (generation === getSessionGeneration()) {
        setData(updated);
        setView(undefined);
      }
    } catch {
      if (generation === getSessionGeneration()) setSaveError(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-label={translate('Achievements')} className={styles.section}>
      {loadError ? (
        <div role="alert">
          {translate('Could not load achievements.')}
          <Button type="link" onClick={() => setAttempt((n) => n + 1)}>
            {translate('Retry')}
          </Button>
        </div>
      ) : !data ? (
        <span role="status">{translate('Loading achievements…')}</span>
      ) : (
        <>
          {overflow === 0 && (
            <button
              type="button"
              className={styles.heading}
              onClick={openCollection}
              aria-label={translate('View achievements')}
            >
              {translate('Achievements')} <RightOutlined />
            </button>
          )}
          <div className={styles.badges}>
            {featured.map((badge) => (
              <button
                type="button"
                key={badge.id}
                className={styles.badge}
                onClick={() => setView(badge)}
                title={badge.title}
                aria-label={badge.title}
              >
                <BadgeImage badge={badge} size={48} />
              </button>
            ))}
            {overflow > 0 && (
              <button
                type="button"
                className={styles.overflow}
                onClick={openCollection}
                aria-label={`${translate('More achievements')} (+${overflow})`}
              >
                +{overflow}
              </button>
            )}
            {earned.length === 0 && <span>{translate('No badges earned yet.')}</span>}
          </div>
          <Modal
            open={view !== undefined}
            title={
              detail ? detail.title : translate(editing ? 'Choose featured badges' : 'Achievements')
            }
            width={detail ? 400 : 560}
            onCancel={() => {
              if (!saving) setView(undefined);
            }}
            closable={!saving}
            keyboard={!saving}
            maskClosable={!saving}
            footer={
              editing ? (
                <>
                  <Button disabled={saving} onClick={openCollection}>
                    {translate('Cancel')}
                  </Button>
                  <Button type="primary" loading={saving} onClick={save}>
                    {translate('Save')}
                  </Button>
                </>
              ) : detail ? (
                <Button onClick={openCollection}>{translate('View achievements')}</Button>
              ) : isOwner && earned.length > 0 ? (
                <Button
                  onClick={() => {
                    setDraft(featured.map(({ id }) => id));
                    setSaveError(false);
                    setView('edit');
                  }}
                >
                  {translate('Choose featured badges')}
                </Button>
              ) : null
            }
          >
            {detail ? (
              <div className={styles.detail}>
                <BadgeImage badge={detail} size={144} />
                <p>{detail.description}</p>
              </div>
            ) : (
              view && (
                <>
                  <Collection
                    earned={earned}
                    isOwner={isOwner}
                    draft={editing ? draft : undefined}
                    setDraft={setDraft}
                    saving={saving}
                  />
                  {editing && saveError && (
                    <p role="alert">{translate('Could not save your badges. Try again.')}</p>
                  )}
                </>
              )
            )}
          </Modal>
        </>
      )}
    </section>
  );
}
