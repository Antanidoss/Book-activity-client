import { useEffect, useState } from 'react';
import { CopyOutlined, EditOutlined, PlusOutlined, ReloadOutlined } from '@ant-design/icons';
import { Button, Empty, Flex, Modal, Spin, Tag, Typography } from 'antd';
import { instanceAxios } from 'api/instanceAxios';
import { StoryCard, type StoryContent, StoryCover } from 'components/stories/Story';
import StoryEditor, { type EditableStory, storiesPath } from './StoryEditor';
import styles from './StoryManager.module.css';

type Summary = Omit<EditableStory, 'target' | 'slides'> & {
  slideCount: number;
  views: number;
  completions: number;
  clicks: number;
};

function status({ startsAt, endsAt }: Summary, now: number) {
  if (!startsAt || !endsAt) return <Tag color="gold">Черновик</Tag>;
  if (Date.parse(endsAt) <= now) return <Tag>Завершена</Tag>;
  if (Date.parse(startsAt) > now) return <Tag color="blue">Запланирована</Tag>;

  return <Tag color="green">В ленте</Tag>;
}

function localDate(value: string) {
  return new Date(value).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
}

function Preview({ story, close }: { story: StoryContent; close: () => void }) {
  const [index, setIndex] = useState(0);

  return (
    <Modal
      open
      centered
      width={370}
      footer={null}
      closable={false}
      onCancel={close}
      aria-label="Предпросмотр истории"
      styles={{ content: { padding: 0, background: 'transparent' } }}
    >
      <StoryCard
        story={story}
        index={index}
        onBack={index ? () => setIndex(index - 1) : undefined}
        onNext={index + 1 < story.slides.length ? () => setIndex(index + 1) : close}
        onClose={close}
      />
    </Modal>
  );
}

function newDraft(): EditableStory {
  return {
    id: crypto.randomUUID(),
    title: '',
    theme: 0,
    target: 0,
    slides: [{ title: '', text: '' }],
    startsAt: null,
    endsAt: null,
    version: 0,
  };
}

function StoryList({
  edit,
  preview,
}: {
  edit: (story: EditableStory) => void;
  preview: (story: StoryContent) => void;
}) {
  const [rows, setRows] = useState<Summary[]>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    setError('');
    setRows(undefined);
    instanceAxios
      .get<Summary[]>(storiesPath)
      .then(({ data }) => {
        if (active) setRows(data);
      })
      .catch(() => {
        if (active) setError('Не удалось загрузить истории. Обновите список.');
      });

    return () => {
      active = false;
    };
  }, [attempt]);

  async function open(id: string, action: 'preview' | 'edit' | 'copy') {
    setLoading(true);
    setError('');
    try {
      const { data } = await instanceAxios.get<EditableStory>(storiesPath + '/' + id);
      if (action === 'preview') preview(data);
      else if (action === 'edit') edit(data);
      else
        edit({
          ...newDraft(),
          title: data.title.slice(0, 14).replace(/[\uD800-\uDBFF]$/, '') + ' · копия',
          theme: data.theme,
          target: data.target,
          slides: data.slides,
        });
    } catch {
      setError('Не удалось открыть историю. Попробуйте ещё раз.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={styles.manager} aria-busy={loading}>
      <Flex justify="space-between" align="center" gap={8} wrap>
        <Typography.Title level={3} style={{ margin: 0 }}>
          Истории
        </Typography.Title>
        <Flex gap={8} wrap>
          <Button
            aria-label="Обновить список"
            title="Обновить список"
            disabled={loading}
            icon={<ReloadOutlined />}
            onClick={() => setAttempt(attempt + 1)}
          />
          <Button
            type="primary"
            disabled={loading}
            icon={<PlusOutlined aria-hidden />}
            onClick={() => edit(newDraft())}
          >
            Создать историю
          </Button>
        </Flex>
      </Flex>
      {error && <p role="alert">{error}</p>}
      {((!rows && !error) || loading) && <Spin />}
      {rows?.length === 0 && <Empty description="Историй пока нет" />}
      {!!rows?.length && (
        <Typography.Text type="secondary">Статистика по уникальным читателям</Typography.Text>
      )}
      {rows?.map((row) => {
        const title = row.title.trim() || 'Без названия';

        return (
          <article className={styles.entry} key={row.id} aria-label={title}>
            <button
              className={styles.cover}
              aria-label={'Открыть историю «' + title + '»'}
              disabled={loading}
              onClick={() => open(row.id, 'preview')}
            >
              <StoryCover story={row} />
            </button>
            <div className={styles.info}>
              <Flex align="center" wrap gap={8}>
                <strong>{title}</strong>
                {status(row, now)}
              </Flex>
              <div>
                Слайдов · {row.slideCount}
                {row.startsAt &&
                  row.endsAt &&
                  ' / ' + localDate(row.startsAt) + ' — ' + localDate(row.endsAt)}
              </div>
              <div>
                Просмотры · {row.views} • Досмотры · {row.completions} • Переходы · {row.clicks}
              </div>
            </div>
            <Flex gap={8} className={styles.actions}>
              <Button
                aria-label="Редактировать"
                title="Редактировать"
                icon={<EditOutlined />}
                disabled={loading}
                onClick={() => open(row.id, 'edit')}
              >
                <span>Изменить</span>
              </Button>
              <Button
                aria-label="Создать копию"
                title="Создать копию"
                icon={<CopyOutlined />}
                disabled={loading}
                onClick={() => open(row.id, 'copy')}
              />
            </Flex>
          </article>
        );
      })}
    </div>
  );
}

export default function StoryManager() {
  const [editing, setEditing] = useState<EditableStory>();
  const [preview, setPreview] = useState<StoryContent>();

  return (
    <>
      {editing ? (
        <StoryEditor initial={editing} back={() => setEditing(undefined)} preview={setPreview} />
      ) : (
        <StoryList edit={setEditing} preview={setPreview} />
      )}
      {preview && <Preview story={preview} close={() => setPreview(undefined)} />}
    </>
  );
}
