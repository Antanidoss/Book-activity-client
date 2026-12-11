import React, { useEffect, useRef, useState } from 'react';
import {
  PictureOutlined,
  CommentOutlined,
  OrderedListOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Form,
  Input,
  Modal,
  Select,
  Segmented,
  Space,
  Typography,
  Upload,
} from 'antd';
import { type DraftIllustration, insertIllustrations, readIllustration } from './draftImages';
import { readPostDraft } from './readPostDraft';
import PostText from './PostText';
import BookMention from 'components/common/BookMention';
import { quoteStyle } from 'components/common/quoteStyle';
import { coverCrop, cropCover } from './coverCrop';
import { useLazyQuery } from '@apollo/client';
import { GET_BOOKS } from 'query/books';
import { apiErrorMessage, instanceAxios } from 'api/instanceAxios';
import { useLanguage } from 'app/language';

type DraftPreview = { content: string; imageUrls: string[] };
type MentionedBook = {
  id: string;
  title: string;
  imageDataBase64?: string;
  openLibraryCoverId?: number;
};

function Thumbnail({ file, x, y, zoom }: { file: File; x: number; y: number; zoom: number }) {
  const [url, setUrl] = useState('');
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const preview = URL.createObjectURL(file);
    setUrl(preview);
    setSize({ width: 0, height: 0 });

    return () => URL.revokeObjectURL(preview);
  }, [file]);
  const crop = size.width && size.height ? coverCrop(size.width, size.height, x, y, zoom) : null;

  return url ? (
    <div className="post-cover-crop">
      <img
        src={url}
        alt=""
        onLoad={(event) =>
          setSize({
            width: event.currentTarget.naturalWidth,
            height: event.currentTarget.naturalHeight,
          })
        }
        style={
          crop
            ? {
                width: `${(size.width / crop.width) * 100}%`,
                height: `${(size.height / crop.height) * 100}%`,
                left: `${(-crop.x / crop.width) * 100}%`,
                top: `${(-crop.y / crop.height) * 100}%`,
              }
            : undefined
        }
      />
    </div>
  ) : null;
}

export default function Composer({ onCreated }: { onCreated: () => void }) {
  const { language } = useLanguage();
  const ru = language === 'ru';
  const selection = useRef<Range | null>(null);
  const checking = useRef(false);
  const [checkingImages, setCheckingImages] = useState(false);
  const [imageErrors, setImageErrors] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const editor = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState('');
  const [showPreview, setShowPreview] = useState(false);
  const [preview, setPreview] = useState('');
  const [cover, setCover] = useState<File>();
  const [cropX, setCropX] = useState(50);
  const [cropY, setCropY] = useState(50);
  const [cropZoom, setCropZoom] = useState(1);
  const [error, setError] = useState('');
  const [books, setBooks] = useState<MentionedBook[]>([]);
  const [draftPreview, setDraftPreview] = useState<DraftPreview | null>(null);
  const [open, setOpen] = useState(false);
  const [bookPickerOpen, setBookPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, { data }] = useLazyQuery(GET_BOOKS);
  const checkImages = async (files: File[], forCover: boolean) => {
    if (checking.current || saving) return;
    checking.current = true;
    setCheckingImages(true);
    setImageErrors([]);
    const current = window.getSelection();
    const insertionPoint =
      current?.rangeCount && editor.current?.contains(current.anchorNode)
        ? current.getRangeAt(0).cloneRange()
        : selection.current?.cloneRange();
    const attached = editor.current?.querySelectorAll('[data-post-image]').length ?? 0;
    const accepted: DraftIllustration[] = [];
    const errors: string[] = [];
    try {
      for (const file of files) {
        let reason = '';
        if (!file.size || file.size > 5 * 1024 * 1024) {
          reason = apiErrorMessage({ errorCode: 4008 });
        } else if (!forCover && attached + accepted.length >= 20) {
          reason = apiErrorMessage({ errorCode: 4012 });
        } else {
          const form = new FormData();
          form.append('image', file);
          try {
            const response = await instanceAxios.post('/api/feed/posts/validate-image', form, {
              validateStatus: (status) => status === 204 || status === 400 || status === 413,
              timeout: 30000,
            });
            if (response.status !== 204) {
              reason = apiErrorMessage(
                response.status === 413 ? { errorCode: 4008 } : response.data,
              );
            }
          } catch {
            reason = ru
              ? 'Проверка не завершилась. Попробуйте прикрепить файл ещё раз.'
              : 'Validation did not finish. Try attaching the file again.';
          }
        }

        if (!reason) {
          if (forCover) {
            setCover(file);
            setCropX(50);
            setCropY(50);
            setCropZoom(1);
          } else {
            try {
              accepted.push(await readIllustration(file));
            } catch {
              reason = ru
                ? 'Не удалось прочитать файл. Выберите его ещё раз.'
                : 'Could not read the file. Select it again.';
            }
          }
        }

        if (reason) errors.push(file.name + ' — ' + reason);
      }

      if (accepted.length && editor.current) {
        selection.current = insertIllustrations(
          editor.current,
          insertionPoint ?? null,
          accepted,
          ru ? 'Убрать ' : 'Remove ',
        );
      }

      setImageErrors(errors);
    } finally {
      checking.current = false;
      setCheckingImages(false);
    }
  };

  useEffect(() => {
    if (!open) return;

    const finishQuote = (event: InputEvent) => {
      if (
        event.inputType !== 'insertParagraph' ||
        event.isComposing ||
        !event.cancelable ||
        event.target !== editor.current
      )
        return;

      const selected = window.getSelection();
      if (!selected?.rangeCount || !selected.isCollapsed) return;
      const caret = selected.getRangeAt(0);
      const node = caret.startContainer;
      const element = node instanceof Element ? node : node.parentElement;
      const quote = element?.closest('blockquote:not(blockquote blockquote)');
      if (!quote || !editor.current?.contains(quote)) return;

      const tail = caret.cloneRange();
      tail.setEnd(quote, quote.childNodes.length);
      if (tail.toString()) return;

      event.preventDefault();
      // Start the paragraph outside inherited formatting, including headings around the quote.
      let block: Element = quote;
      const container = quote.closest('li') ?? editor.current;
      while (block.parentElement && block.parentElement !== container) block = block.parentElement;
      if (block !== quote) {
        const rest = document.createRange();
        rest.selectNode(block);
        rest.setStartAfter(quote);
        if (rest.toString() || rest.cloneContents().querySelector('br'))
          block.after(rest.extractContents());
      }

      caret.setStartAfter(block);
      caret.collapse(true);
      selected.removeAllRanges();
      selected.addRange(caret);
      document.execCommand('insertHTML', false, '<div><br></div>');
    };

    document.addEventListener('beforeinput', finishQuote);

    return () => document.removeEventListener('beforeinput', finishQuote);
  }, [open]);

  const quoteSelection = () => {
    const selected = window.getSelection();
    const range =
      selected?.rangeCount && !selected.isCollapsed ? selected.getRangeAt(0) : selection.current;
    if (
      !selected ||
      !range ||
      range.collapsed ||
      !editor.current?.contains(range.commonAncestorContainer)
    ) {
      setError(
        ru
          ? 'Выделите текст, который хотите оформить как цитату.'
          : 'Select the text you want to quote.',
      );
      editor.current?.focus();

      return;
    }

    const contents = range.cloneContents();
    if (contents.querySelector('li,ul,ol')) {
      setError(
        ru
          ? 'Выделите текст внутри одного пункта списка, чтобы оформить цитату.'
          : 'Select text within a single list item to quote it.',
      );

      return;
    }

    const quote = document.createElement('blockquote');
    Object.assign(quote.style, quoteStyle, {
      borderRadius: quoteStyle.borderRadius + 'px',
      marginInline: '0',
    });
    quote.append(contents);
    editor.current.focus();
    selected.removeAllRanges();
    selected.addRange(range);
    document.execCommand('insertHTML', false, quote.outerHTML);
    selection.current = null;
    setError('');
  };

  const submit = async () => {
    if (checking.current || saving) return;
    setSubmitted(true);
    const { content, images, partCount, hasText } = readPostDraft(editor.current);
    if (!title.trim() || !hasText) {
      setDraftPreview(null);
      setError(hasText ? '' : ru ? 'Введите текст поста.' : 'Enter the post text.');

      return;
    }

    if (partCount > 200 || content.length > 30000) {
      setDraftPreview(null);
      setError(
        ru
          ? 'Сократите текст или упростите форматирование.'
          : 'Shorten the text or simplify its formatting.',
      );

      return;
    }

    const form = new FormData();
    form.append('title', title.trim());
    if (showPreview && preview.trim()) form.append('preview', preview.trim());
    form.append('content', content);
    books.forEach((book) => form.append('bookIds', book.id));
    images.forEach((image) => form.append('images', image));
    setError('');
    setSaving(true);
    try {
      if (cover) {
        try {
          form.append('cover', await cropCover(cover, cropX, cropY, cropZoom));
        } catch {
          setError(
            ru
              ? 'Не удалось обработать обложку. Выберите изображение ещё раз.'
              : 'Could not process the cover. Select the image again.',
          );

          return;
        }
      }

      const result = await instanceAxios.post('/api/feed/posts', form, {
        validateStatus: (status) => status === 204 || status === 400 || status === 413,
      });
      if (result.status === 400 || result.status === 413) {
        setDraftPreview(null);
        setError(apiErrorMessage(result.status === 413 ? { errorCode: 4008 } : result.data));

        return;
      }

      setImageErrors([]);
      setSubmitted(false);
      setDraftPreview(null);
      selection.current = null;
      setTitle('');
      setPreview('');
      setShowPreview(false);
      setCover(undefined);
      if (editor.current) editor.current.innerHTML = '';
      setBooks([]);
      setOpen(false);
      onCreated();
    } catch {
      /* API reports the error. */
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button type="primary" onClick={() => setOpen(true)}>
        {ru ? 'Создать пост' : 'Create post'}
      </Button>
      <Modal
        title={ru ? 'Новый пост' : 'New post'}
        width={920}
        className="post-composer"
        open={open}
        onCancel={() => {
          setBookPickerOpen(false);
          setDraftPreview(null);
          setOpen(false);
        }}
        closable={!saving && !checkingImages}
        maskClosable={!saving && !checkingImages}
        keyboard={!saving && !checkingImages}
        footer={null}
      >
        <Segmented
          className="post-mode"
          aria-label={ru ? 'Режим редактора' : 'Editor mode'}
          value={draftPreview ? 'preview' : 'edit'}
          disabled={saving || checkingImages}
          options={[
            { value: 'edit', label: ru ? 'Редактор' : 'Editor' },
            { value: 'preview', label: ru ? 'Предпросмотр' : 'Preview' },
          ]}
          onChange={(mode) => {
            if (mode === 'edit') setDraftPreview(null);
            else {
              const { content, imageUrls } = readPostDraft(editor.current);
              setDraftPreview({ content, imageUrls });
              setBookPickerOpen(false);
            }
          }}
        />
        {draftPreview && (
          <article className="post-article">
            <h2>{title.trim() || (ru ? 'Заголовок' : 'Title')}</h2>
            <PostText content={draftPreview.content} imageUrls={draftPreview.imageUrls} ru={ru} />
            {books.length > 0 && (
              <Space direction="vertical" style={{ width: '100%' }}>
                {books.map((book) => (
                  <BookMention key={book.id} book={book} preview />
                ))}
              </Space>
            )}
          </article>
        )}
        <div hidden={!!draftPreview}>
          <Form.Item
            validateStatus={submitted && !title.trim() ? 'error' : undefined}
            help={
              submitted && !title.trim()
                ? ru
                  ? 'Введите заголовок поста.'
                  : 'Enter the post title.'
                : undefined
            }
          >
            <Input
              className="post-title-input"
              value={title}
              disabled={saving}
              maxLength={200}
              required
              aria-label={ru ? 'Заголовок поста' : 'Post title'}
              placeholder={ru ? 'Заголовок' : 'Title'}
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  editor.current?.focus();
                }
              }}
            />
          </Form.Item>
          <Card size="small" className="post-editor-frame">
            <div
              ref={editor}
              onFocus={() => {
                selection.current = null;
              }}
              onBlur={() => {
                const selected = window.getSelection();
                selection.current =
                  selected?.rangeCount && editor.current?.contains(selected.anchorNode)
                    ? selected.getRangeAt(0).cloneRange()
                    : null;
              }}
              onClick={(event) => {
                const button = (event.target as HTMLElement).closest('button');
                const block = button?.closest('[data-post-image]');
                if (!block || saving || checking.current) return;
                const range = document.createRange();
                range.selectNode(block);
                editor.current?.focus();
                const selected = window.getSelection();
                selected?.removeAllRanges();
                selected?.addRange(range);
                document.execCommand('delete');
              }}
              onInput={() => setError('')}
              onDrop={(event) => event.preventDefault()}
              contentEditable={!saving}
              role="textbox"
              aria-label={ru ? 'Текст поста' : 'Post text'}
              aria-multiline="true"
              aria-disabled={saving}
              suppressContentEditableWarning
              className="post-body-input"
              aria-required="true"
              data-placeholder={ru ? 'Начните писать пост…' : 'Start writing your post…'}
              onPaste={(e) => {
                e.preventDefault();
                document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
              }}
            />
            <Space wrap style={{ marginBlock: 8 }}>
              <Button
                disabled={saving}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => document.execCommand('formatBlock', false, 'h3')}
                aria-label={ru ? 'Заголовок' : 'Heading'}
              >
                H
              </Button>
              <Button
                disabled={saving}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => document.execCommand('bold')}
                aria-label={ru ? 'Жирный' : 'Bold'}
              >
                <b>B</b>
              </Button>
              <Button
                disabled={saving}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => document.execCommand('italic')}
                aria-label={ru ? 'Курсив' : 'Italic'}
              >
                <i>I</i>
              </Button>
              {[
                {
                  command: 'insertOrderedList',
                  label: ru ? 'Нумерованный список' : 'Numbered list',
                  icon: <OrderedListOutlined />,
                },
                {
                  command: 'insertUnorderedList',
                  label: ru ? 'Маркированный список' : 'Bulleted list',
                  icon: <UnorderedListOutlined />,
                },
              ].map(({ command, label, icon }) => (
                <Button
                  key={command}
                  disabled={saving}
                  icon={icon}
                  aria-label={label}
                  title={label}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    const range = selection.current;
                    editor.current?.focus();
                    const selected = window.getSelection();
                    if (
                      range &&
                      selected &&
                      editor.current?.contains(range.commonAncestorContainer)
                    ) {
                      selected.removeAllRanges();
                      selected.addRange(range);
                    }

                    document.execCommand(command);
                  }}
                />
              ))}
              <Upload
                multiple
                showUploadList={false}
                disabled={saving || checkingImages}
                beforeUpload={(file, batch) => {
                  if (file === batch[0]) void checkImages(batch, false);

                  return Upload.LIST_IGNORE;
                }}
              >
                <Button icon={<PictureOutlined />} disabled={saving || checkingImages}>
                  {ru ? 'Вставить изображения' : 'Insert images'}
                </Button>
              </Upload>
              <Button
                disabled={saving}
                icon={<CommentOutlined aria-hidden="true" />}
                onMouseDown={(event) => event.preventDefault()}
                onClick={quoteSelection}
              >
                {ru ? 'Цитата' : 'Quote'}
              </Button>
            </Space>
            <Typography.Text type="secondary" className="post-quote-hint">
              {ru
                ? 'Enter в конце цитаты — обычный абзац. Shift+Enter — новая строка внутри цитаты.'
                : 'Press Enter at the end of a quote to start a normal paragraph. Shift+Enter adds a line inside the quote.'}
            </Typography.Text>
          </Card>
          {error && <Alert role="alert" type="error" showIcon message={error} />}
          <section className="post-feed-settings">
            <Checkbox
              checked={showPreview}
              disabled={saving}
              onChange={(event) => setShowPreview(event.target.checked)}
            >
              {ru ? 'Добавить анонс для ленты' : 'Add a feed excerpt'}
            </Checkbox>
            {showPreview && (
              <Form.Item
                layout="vertical"
                label={ru ? 'Анонс для ленты' : 'Feed excerpt'}
                htmlFor="post-preview"
              >
                <Input.TextArea
                  id="post-preview"
                  aria-label={ru ? 'Анонс для ленты' : 'Feed excerpt'}
                  rows={2}
                  maxLength={500}
                  value={preview}
                  disabled={saving}
                  placeholder={
                    ru
                      ? 'Если пост не поместится в ленте, читатели увидят этот анонс'
                      : 'Readers will see this excerpt if the full post does not fit in the feed'
                  }
                  onChange={(event) => setPreview(event.target.value)}
                />
              </Form.Item>
            )}
            <div className="post-image-picker">
              <Upload
                showUploadList={false}
                disabled={saving || checkingImages}
                beforeUpload={(file) => {
                  void checkImages([file], true);

                  return Upload.LIST_IGNORE;
                }}
              >
                <Button icon={<PictureOutlined />} disabled={saving || checkingImages}>
                  {cover
                    ? ru
                      ? 'Заменить обложку анонса'
                      : 'Replace feed cover'
                    : ru
                      ? 'Добавить обложку анонса'
                      : 'Add feed cover'}
                </Button>
              </Upload>
              {cover && (
                <div className="post-cover-preview">
                  <Thumbnail file={cover} x={cropX} y={cropY} zoom={cropZoom} />
                  <label>
                    {ru ? 'По горизонтали' : 'Horizontal position'}
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={cropX}
                      disabled={saving || checkingImages}
                      onChange={(event) => setCropX(Number(event.target.value))}
                    />
                  </label>
                  <label>
                    {ru ? 'По вертикали' : 'Vertical position'}
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={cropY}
                      disabled={saving || checkingImages}
                      onChange={(event) => setCropY(Number(event.target.value))}
                    />
                  </label>
                  <label>
                    {ru ? 'Масштаб' : 'Zoom'}
                    <input
                      type="range"
                      min="1"
                      max="3"
                      step="0.05"
                      value={cropZoom}
                      disabled={saving || checkingImages}
                      onChange={(event) => setCropZoom(Number(event.target.value))}
                    />
                  </label>
                  <Button
                    size="small"
                    disabled={saving || checkingImages}
                    onClick={() => setCover(undefined)}
                  >
                    {ru ? 'Убрать обложку' : 'Remove cover'}
                  </Button>
                </div>
              )}
              {checkingImages && (
                <Typography.Text role="status">
                  {ru ? 'Проверяем изображения…' : 'Checking images…'}
                </Typography.Text>
              )}
              <span className="post-field-hint">
                {ru
                  ? 'Одна обложка для ленты и до 20 изображений в тексте. PNG или JPG, до 5 МБ каждый.'
                  : 'One feed cover and up to 20 images in the text. PNG or JPG, up to 5 MB each.'}
              </span>
            </div>
            {imageErrors.length > 0 && (
              <Alert
                role="alert"
                type="error"
                showIcon
                message={imageErrors.map((reason, i) => (
                  <div key={i}>{reason}</div>
                ))}
              />
            )}
          </section>
        </div>
        <Space wrap style={{ marginTop: 12 }}>
          {!draftPreview && (
            <Select
              mode="multiple"
              maxCount={20}
              disabled={saving}
              showSearch
              allowClear
              filterOption={false}
              open={bookPickerOpen}
              onOpenChange={setBookPickerOpen}
              onSelect={() => setBookPickerOpen(false)}
              value={books.map((book) => book.id)}
              onChange={(ids: string[]) => {
                const options: MentionedBook[] = [...books, ...(data?.books?.items ?? [])];
                setBooks(
                  ids.map((id) => options.find((book) => book.id === id) ?? { id, title: id }),
                );
              }}
              placeholder={ru ? 'Упомянуть книги' : 'Mention books'}
              aria-label={ru ? 'Упомянуть книги' : 'Mention books'}
              style={{ minWidth: 230, maxWidth: '100%' }}
              onFocus={() => search({ variables: { skip: 0, take: 10 } })}
              onSearch={(value) =>
                search({ variables: { skip: 0, take: 10, filter: { title: { contains: value } } } })
              }
              options={(data?.books?.items ?? []).map((b: { id: string; title: string }) => ({
                value: b.id,
                label: b.title,
              }))}
            />
          )}
          <Button type="primary" loading={saving} disabled={checkingImages} onClick={submit}>
            {ru ? 'Опубликовать' : 'Publish'}
          </Button>
        </Space>
      </Modal>
    </>
  );
}
