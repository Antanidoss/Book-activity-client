import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Flex, Input, Radio, Select, Typography } from 'antd';
import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  CheckOutlined,
  DeleteOutlined,
  EyeOutlined,
  PictureOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { instanceAxios } from 'api/instanceAxios';
import {
  StoryArt,
  StoryCard,
  type StoryContent,
  StoryCover,
  type StorySlide,
  storyThemes,
  targetNames,
} from 'components/stories/Story';
import { storyImage } from './storyImage';
import styles from './StoryManager.module.css';

export const storiesPath = '/api/admin/stories';
type Dates = { startsAt: string | null; endsAt: string | null };
export type EditableStory = StoryContent & Dates & { id: string; version: number };

const draftDates = { startsAt: null, endsAt: null };
const themeNames = ['ДНК', 'Вершина', 'Луна', 'Цитата'];
const week = 7 * 86400000;

function localTime(date: Date) {
  if (!Number.isFinite(date.getTime())) return '';

  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function useStorySave(initial: EditableStory, story: StoryContent, back: () => void) {
  const { id, startsAt } = initial;
  const [version, setVersion] = useState(initial.version);
  const [saving, setSaving] = useState<'auto' | 'manual'>();
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(initial.version || !initial.title ? story : undefined);
  const attempted = useRef<StoryContent>();
  const dirty = saved !== story;

  const save = useCallback(
    async (dates: Dates, auto = false) => {
      setSaving(auto ? 'auto' : 'manual');
      setError('');
      attempted.current = story;
      try {
        const { data } = await instanceAxios.put<{ version: number }>(
          storiesPath + '/' + id,
          {
            ...story,
            ...dates,
            version,
          },
          { timeout: 30000 },
        );
        setVersion(data.version);
        setSaved(story);
        if (!auto) back();
      } catch (e) {
        setError(
          (e as { response?: { status?: number } }).response?.status === 409
            ? 'История уже изменена. Скопируйте свои правки и откройте историю заново.'
            : 'Не удалось сохранить историю. Попробуйте ещё раз.',
        );
      } finally {
        setSaving(undefined);
      }
    },
    [id, story, version, back],
  );

  useEffect(() => {
    if (startsAt || !dirty || saving || attempted.current === story) return;
    const timer = window.setTimeout(() => void save(draftDates, true), 600);

    return () => clearTimeout(timer);
  }, [startsAt, dirty, saving, story, save]);

  return { save, saving, dirty, error, version };
}

type Props = { initial: EditableStory; back: () => void; preview: (story: StoryContent) => void };

export default function StoryEditor({ initial, back, preview }: Props) {
  const { title, theme, target, slides, startsAt, endsAt } = initial;
  const [story, setStory] = useState<StoryContent>(() => ({
    title,
    theme,
    target,
    slides: slides.map((slide) => ({ ...slide, title: slide.title ?? '', text: slide.text ?? '' })),
  }));
  const [index, setIndex] = useState(0);
  const [opened] = useState(Date.now);
  const expired = !!endsAt && Date.parse(endsAt) <= opened;
  const scheduled = !!startsAt && Date.parse(startsAt) > opened;
  const live = !!startsAt && !expired && !scheduled;
  const [schedule, setSchedule] = useState(scheduled);
  const initialStart = scheduled ? localTime(new Date(startsAt)) : '';
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState<string>();
  const [validation, setValidation] = useState('');
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState(false);
  const { save, saving, dirty, error, version } = useStorySave(initial, story, back);
  const slide = story.slides[index];
  const total = story.slides.length;
  const locked = uploading || saving === 'manual';
  const changedStart = schedule !== scheduled || (schedule && start !== initialStart);
  const changedDates = changedStart || end !== undefined;
  const originalEnd = expired ? null : endsAt;
  const defaultEnd = originalEnd
    ? new Date(originalEnd)
    : new Date((schedule && start ? Date.parse(start) : opened) + week);
  const editingPublication = (scheduled || live) && schedule === scheduled;

  useEffect(() => {
    if (!dirty && !changedDates && !uploading && !saving) return;

    function warn(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }

    window.addEventListener('beforeunload', warn);

    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, changedDates, uploading, saving]);

  function update(patch: Partial<StoryContent>) {
    setValidation('');
    setStory((current) => ({ ...current, ...patch }));
  }

  function editSlide(patch: Partial<StorySlide>) {
    setValidation('');
    setStory((current) => ({
      ...current,
      slides: current.slides.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  function select(i: number) {
    setIndex(i);
    setImageError(false);
  }

  function move(to: number) {
    const items = story.slides.slice();
    [items[index], items[to]] = [items[to], items[index]];
    update({ slides: items });
    select(to);
  }

  async function upload(file: File) {
    setUploading(true);
    setImageError(false);
    try {
      editSlide({ image: await storyImage(file) });
    } catch {
      setImageError(true);
    } finally {
      setUploading(false);
    }
  }

  function publish() {
    const invalid = story.slides.findIndex((item) => !item.title.trim() || !item.text.trim());
    if (invalid >= 0) select(invalid);
    if (!story.title.trim() || invalid >= 0)
      return setValidation('Заполните название истории, заголовок и текст каждого слайда.');

    const now = Date.now();
    const from = schedule ? new Date(!changedStart && startsAt ? startsAt : start) : new Date(now);
    if (schedule && (!(from.getTime() > now) || localTime(from) !== start))
      return setValidation('Укажите будущее время начала.');
    const until = new Date(end ?? originalEnd ?? from.getTime() + week);
    if (!(until > from) || (end !== undefined && localTime(until) !== end))
      return setValidation('Окончание должно быть позже начала и текущего времени.');

    setValidation('');
    void save({
      startsAt: !changedStart && !expired && startsAt ? startsAt : from.toISOString(),
      endsAt: end === undefined && originalEnd ? originalEnd : until.toISOString(),
    });
  }

  function leave() {
    if (!startsAt && dirty && !error) return void save(draftDates);
    if ((dirty || changedDates) && !window.confirm('Выйти без сохранения изменений?')) return;
    back();
  }

  function saveStatus() {
    if (saving) return 'Сохранение…';
    if (error) return '';
    if (startsAt) return dirty || changedDates ? 'Есть изменения' : '';
    if (dirty) return 'Не сохранено';

    return version ? 'Черновик сохранён' : '';
  }

  return (
    <div className={styles.manager}>
      <Flex wrap align="center" justify="space-between">
        <Button
          type="link"
          disabled={locked || !!saving}
          onClick={leave}
          icon={<ArrowLeftOutlined aria-hidden />}
        >
          Все истории
        </Button>
        <Button type="link" onClick={() => preview(story)} icon={<EyeOutlined aria-hidden />}>
          Предпросмотр
        </Button>
      </Flex>
      <div className={styles.editor}>
        <fieldset className={styles.form} disabled={saving === 'manual'}>
          <Flex align="center" gap={14}>
            <div className={styles.cover}>
              <StoryCover story={story} />
            </div>
            <label className={styles.field}>
              Название на обложке
              <Input
                maxLength={22}
                placeholder="Название истории"
                value={story.title}
                onChange={(e) => update({ title: e.target.value })}
              />
            </label>
          </Flex>
          <Flex gap={10} wrap align="center">
            <strong>Оформление</strong>
            {storyThemes.map((color, i) => (
              <button
                key={color}
                className={styles.swatch}
                style={{ backgroundColor: color }}
                aria-pressed={story.theme === i}
                aria-label={themeNames[i]}
                title={themeNames[i]}
                onClick={() => update({ theme: i })}
              >
                {story.theme === i && <CheckOutlined />}
              </button>
            ))}
          </Flex>
          <Flex justify="space-between" align="center" wrap className={styles.split}>
            <strong>
              Слайд {index + 1} из {total}
            </strong>
            <Flex>
              <Button
                type="text"
                icon={<ArrowLeftOutlined />}
                aria-label="Переместить влево"
                disabled={locked || !index}
                onClick={() => move(index - 1)}
              />
              <Button
                type="text"
                icon={<ArrowRightOutlined />}
                aria-label="Переместить вправо"
                disabled={locked || index === total - 1}
                onClick={() => move(index + 1)}
              />
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                aria-label="Удалить слайд"
                disabled={locked || total === 1}
                onClick={() => {
                  update({ slides: story.slides.filter((_, i) => i !== index) });
                  select(Math.min(index, total - 2));
                }}
              />
            </Flex>
          </Flex>
          <Flex wrap gap={9}>
            {story.slides.map((item, i) => (
              <button
                key={i}
                className={styles.slide}
                style={{ backgroundColor: storyThemes[story.theme] }}
                disabled={locked}
                aria-label={'Слайд ' + (i + 1)}
                aria-pressed={index === i}
                onClick={() => select(i)}
              >
                {i + 1}
                {item.image ? (
                  <img alt="" src={item.image} />
                ) : (
                  <StoryArt theme={story.theme} index={i} />
                )}
              </button>
            ))}
            <Button
              aria-label="Добавить слайд"
              type="dashed"
              icon={<PlusOutlined />}
              disabled={locked || total >= 10}
              style={{ width: 43, height: 53, borderRadius: 7 }}
              onClick={() => {
                update({ slides: [...story.slides, { title: '', text: '' }] });
                select(total);
              }}
            />
          </Flex>
          <label className={styles.field}>
            Заголовок
            <Input.TextArea
              rows={2}
              maxLength={65}
              placeholder="Что нового?"
              value={slide.title}
              onChange={(e) => editSlide({ title: e.target.value })}
            />
          </label>
          <label className={styles.field}>
            Текст
            <Input.TextArea
              rows={3}
              maxLength={160}
              placeholder="Как это пригодится читателю?"
              value={slide.text}
              onChange={(e) => editSlide({ text: e.target.value })}
            />
          </label>
          <Flex gap={8} wrap align="center">
            <label className={styles.upload}>
              <PictureOutlined aria-hidden />
              {uploading ? 'Обработка…' : slide.image ? 'Заменить картинку' : 'Добавить картинку'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={locked}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void upload(file);
                }}
              />
            </label>
            {slide.image && (
              <Button
                type="link"
                disabled={locked}
                onClick={() => {
                  setImageError(false);
                  editSlide({ image: null });
                }}
              >
                Убрать
              </Button>
            )}
          </Flex>
          {imageError && (
            <div role="alert">
              Не удалось открыть картинку. Выберите PNG, JPEG или WebP до 5 МБ.
            </div>
          )}
          <div className={styles.field}>
            <label htmlFor="story-target">Кнопка на последнем слайде</label>
            <Select
              id="story-target"
              disabled={saving === 'manual'}
              value={story.target}
              options={targetNames.map((label, value) => ({ label, value }))}
              onChange={(target) => update({ target })}
            />
          </div>
        </fieldset>
        <div className={styles.preview}>
          <Flex justify="space-between">
            <strong>Так увидит читатель</strong>
            <span>
              {index + 1} / {total}
            </span>
          </Flex>
          <StoryCard story={story} index={index} onNext={() => preview(story)} />
        </div>
      </div>
      <div className={styles.split}>
        <Radio.Group
          aria-label="Время публикации"
          disabled={saving === 'manual'}
          value={schedule}
          onChange={(e) => {
            setSchedule(e.target.value);
            setValidation('');
          }}
        >
          <Radio value={false}>{live ? 'В ленте' : 'Сейчас'}</Radio>
          <Radio value={true}>По расписанию</Radio>
        </Radio.Group>
        <Flex gap={12} wrap className={styles.dates}>
          {schedule && (
            <label className={styles.field}>
              Начало
              <Input
                type="datetime-local"
                value={start}
                disabled={saving === 'manual'}
                onChange={(e) => {
                  setStart(e.target.value);
                  setValidation('');
                }}
              />
            </label>
          )}
          <label className={styles.field}>
            Окончание
            <Input
              type="datetime-local"
              value={end ?? localTime(defaultEnd)}
              disabled={saving === 'manual'}
              onChange={(e) => {
                setEnd(e.target.value);
                setValidation('');
              }}
            />
          </label>
        </Flex>
        <Typography.Text type="secondary">
          Местное время. По умолчанию история видна 7 дней.
        </Typography.Text>
      </div>
      {(error || validation) && <div role="alert">{error || validation}</div>}
      <Flex gap={12} wrap align="center" justify="end">
        <span role="status" className={styles.status}>
          {saveStatus()}
        </span>
        <Button
          disabled={locked || !!saving}
          onClick={() => (!startsAt && !dirty && version ? back() : save(draftDates))}
        >
          {startsAt ? 'Снять с публикации' : 'В черновики'}
        </Button>
        <Button type="primary" disabled={locked || !!saving} onClick={publish}>
          {editingPublication ? 'Сохранить изменения' : schedule ? 'Запланировать' : 'Опубликовать'}
        </Button>
      </Flex>
    </div>
  );
}
