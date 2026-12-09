import React, { useEffect, useRef, useState } from 'react';
import { PictureOutlined } from '@ant-design/icons';
import { Button, Modal, Select, Space } from 'antd';
import { useLazyQuery } from '@apollo/client';
import { GET_BOOKS } from 'query/books';
import { instanceAxios } from 'api/instanceAxios';
import { useLanguage } from 'app/language';

export type Part = { text: string; bold?: boolean; italic?: boolean; heading?: boolean };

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
  const filePicker = useRef<HTMLInputElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState('');
  const [preview, setPreview] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [cover, setCover] = useState<File>();
  const [error, setError] = useState('');
  const [bookIds, setBookIds] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [bookPickerOpen, setBookPickerOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, { data }] = useLazyQuery(GET_BOOKS);
  const submit = async () => {
    const parts: Part[] = [];
    const visit = (node: Node, bold = false, italic = false, heading = false) => {
      if (node.nodeType === Node.TEXT_NODE)
        parts.push({ text: node.textContent ?? '', bold, italic, ...(heading && { heading }) });
      else if (node instanceof HTMLElement) {
        const b = bold || node.tagName === 'B' || node.tagName === 'STRONG';
        const i = italic || node.tagName === 'I' || node.tagName === 'EM';
        const h = heading || node.tagName === 'H3';
        if (node.tagName === 'BR') parts.push({ text: '\n', bold: b, italic: i });
        else {
          if ((node.tagName === 'DIV' || node.tagName === 'H3') && parts.length)
            parts.push({ text: '\n' });
          node.childNodes.forEach((child) => visit(child, b, i, h));
        }
      }
    };

    editor.current?.childNodes.forEach((n) => visit(n));
    const content = JSON.stringify(parts);
    if (!title.trim() || !preview.trim() || !parts.some((p) => p.text.trim())) {
      setError(
        ru
          ? 'Заполните заголовок, текст поста и анонс.'
          : 'Enter a title, post text and feed excerpt.',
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
    form.append('preview', preview.trim());
    form.append('content', content);
    bookIds.forEach((id) => form.append('bookIds', id));
    images.forEach((image) => form.append('images', image));
    if (cover) form.append('coverIndex', String(images.indexOf(cover)));
    setError('');
    setSaving(true);
    try {
      await instanceAxios.post('/api/feed/posts', form);
      setTitle('');
      setPreview('');
      setImages([]);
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
        closable={!saving}
        maskClosable={!saving}
        keyboard={!saving}
        footer={null}
      >
        <input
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
        <div
          ref={editor}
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
        <Space style={{ marginBlock: 8 }}>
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
        </Space>
        <section className="post-feed-settings">
          <label className="post-field">
            {ru ? 'Анонс для ленты' : 'Feed excerpt'}
            <textarea
              required
              rows={2}
              maxLength={500}
              value={preview}
              disabled={saving}
              placeholder={
                ru ? 'Коротко о том, что ждёт читателя' : 'Introduce your post to readers'
              }
              onChange={(event) => setPreview(event.target.value)}
            />
          </label>
          <div className="post-image-picker">
            <Button
              icon={<PictureOutlined />}
              disabled={saving || images.length >= 4}
              onClick={() => filePicker.current?.click()}
            >
              {ru ? 'Добавить изображения' : 'Add images'}
            </Button>
            <span className="post-field-hint">
              {ru
                ? 'До 4 файлов PNG или JPG, до 5 МБ и 24 Мп каждый'
                : 'Up to 4 PNG or JPG files, up to 5 MB and 24 MP each'}
            </span>
            <input
              ref={filePicker}
              hidden
              type="file"
              accept="image/png,image/jpeg"
              multiple
              disabled={saving}
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = '';
                if (!files.length) return;
                if (
                  files.length + images.length > 4 ||
                  files.some(
                    (file) =>
                      !['image/jpeg', 'image/png'].includes(file.type) ||
                      !file.size ||
                      file.size > 5 * 1024 * 1024,
                  )
                ) {
                  setError(
                    ru
                      ? 'Выберите до 4 непустых изображений PNG или JPG размером до 5 МБ каждое.'
                      : 'Choose up to 4 non-empty PNG or JPG images of up to 5 MB each.',
                  );

                  return;
                }

                setImages([...images, ...files]);
                setCover(cover ?? files[0]);
                setError('');
              }}
            />
          </div>
          {images.length > 0 && (
            <fieldset className="post-cover-picker">
              <legend>{ru ? 'Обложка для ленты' : 'Feed cover'}</legend>
              <div className="post-thumbnails">
                {images.map((file, index) => (
                  <div key={index} className="post-thumbnail">
                    <label>
                      <Thumbnail file={file} />
                      <span>
                        <input
                          type="radio"
                          name="post-cover"
                          checked={cover === file}
                          disabled={saving}
                          onChange={() => setCover(file)}
                        />{' '}
                        {file.name}
                      </span>
                    </label>
                    <Button
                      size="small"
                      disabled={saving}
                      aria-label={(ru ? 'Убрать ' : 'Remove ') + file.name}
                      onClick={() => {
                        const rest = images.filter((_, position) => position !== index);
                        setImages(rest);
                        if (cover === file) setCover(rest[0]);
                      }}
                    >
                      {ru ? 'Убрать' : 'Remove'}
                    </Button>
                  </div>
                ))}
              </div>
            </fieldset>
          )}
        </section>
        {error && (
          <p role="alert" className="post-error">
            {error}
          </p>
        )}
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
          <Button type="primary" loading={saving} onClick={submit}>
            {ru ? 'Опубликовать' : 'Publish'}
          </Button>
        </Space>
      </Modal>
    </>
  );
}
