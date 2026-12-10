import React, { useEffect, useRef, useState } from 'react';
import { PictureOutlined, CommentOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Typography,
  Upload,
} from 'antd';
import {
  type DraftIllustration,
  illustrationFile,
  insertIllustrations,
  readIllustration,
} from './draftImages';
import { quoteStyle } from 'components/common/quoteStyle';
import { useLazyQuery } from '@apollo/client';
import { GET_BOOKS } from 'query/books';
import { apiErrorMessage, instanceAxios } from 'api/instanceAxios';
import { useLanguage } from 'app/language';

export type Part = ({ text: string; imageIndex?: never } | { imageIndex: number; text?: never }) & {
  bold?: boolean;
  italic?: boolean;
  heading?: boolean;
  quote?: boolean;
};

function Thumbnail({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const preview = URL.createObjectURL(file);
    setUrl(preview);

    return () => URL.revokeObjectURL(preview);
  }, [file]);

  return url ? <img src={url} alt="" className="post-cover" /> : null;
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
  const [error, setError] = useState('');
  const [bookIds, setBookIds] = useState<string[]>([]);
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
          if (forCover) setCover(file);
          else {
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
      while (block.parentElement && block.parentElement !== editor.current)
        block = block.parentElement;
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

    const quote = document.createElement('blockquote');
    Object.assign(quote.style, quoteStyle, {
      borderRadius: quoteStyle.borderRadius + 'px',
      marginInline: '0',
    });
    quote.append(range.cloneContents());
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
    const parts: Part[] = [];
    const images: File[] = [];
    const visit = (node: Node, bold = false, italic = false, heading = false, quote = false) => {
      if (node.nodeType === Node.TEXT_NODE)
        parts.push({
          text: node.textContent ?? '',
          bold,
          italic,
          ...(heading && { heading }),
          ...(quote && { quote }),
        });
      else if (node instanceof HTMLElement) {
        if (node.hasAttribute('data-post-image')) {
          const image = node.querySelector('img');
          if (image) {
            parts.push({ imageIndex: images.length });
            images.push(illustrationFile(image));
          }

          return;
        }

        const b = bold || node.tagName === 'B' || node.tagName === 'STRONG';
        const i = italic || node.tagName === 'I' || node.tagName === 'EM';
        const h = heading || node.tagName === 'H3';
        const q = quote || node.tagName === 'BLOCKQUOTE';
        if (node.tagName === 'BR')
          parts.push({ text: '\n', bold: b, italic: i, ...(q && { quote: true }) });
        else {
          const paragraph = node.matches('div,p,h3');
          if (paragraph && parts.length && !!parts[parts.length - 1].quote === q)
            parts.push({ text: '\n', ...(q && { quote: true }) });
          node.childNodes.forEach((child) => visit(child, b, i, h, q));
          const next = node.nextSibling;
          if (
            paragraph &&
            next &&
            !(next instanceof Element && next.matches('div,p,h3,blockquote'))
          ) {
            parts.push({ text: '\n', ...(q && { quote: true }) });
          }
        }
      }
    };

    editor.current?.childNodes.forEach((n) => visit(n));
    const content = JSON.stringify(parts);
    if (!title.trim() || !parts.some((p) => p.text?.trim())) {
      setError(
        parts.some((p) => p.text?.trim())
          ? ''
          : ru
            ? 'Введите текст поста.'
            : 'Enter the post text.',
      );

      return;
    }

    if (parts.length > 200 || content.length > 30000) {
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
    bookIds.forEach((id) => form.append('bookIds', id));
    images.forEach((image) => form.append('images', image));
    if (cover) form.append('cover', cover);
    setError('');
    setSaving(true);
    try {
      const result = await instanceAxios.post('/api/feed/posts', form, {
        validateStatus: (status) => status === 204 || status === 400 || status === 413,
      });
      if (result.status === 400 || result.status === 413) {
        setError(apiErrorMessage(result.status === 413 ? { errorCode: 4008 } : result.data));

        return;
      }

      setImageErrors([]);
      setSubmitted(false);
      selection.current = null;
      setTitle('');
      setPreview('');
      setShowPreview(false);
      setCover(undefined);
      if (editor.current) editor.current.innerHTML = '';
      setBookIds([]);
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
          setOpen(false);
        }}
        closable={!saving && !checkingImages}
        maskClosable={!saving && !checkingImages}
        keyboard={!saving && !checkingImages}
        footer={null}
      >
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
                <Thumbnail file={cover} />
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
        <Space wrap style={{ marginTop: 12 }}>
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
            value={bookIds}
            onChange={setBookIds}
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
          <Button type="primary" loading={saving} disabled={checkingImages} onClick={submit}>
            {ru ? 'Опубликовать' : 'Publish'}
          </Button>
        </Space>
      </Modal>
    </>
  );
}
