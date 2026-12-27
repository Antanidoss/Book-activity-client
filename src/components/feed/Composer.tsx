import { postAssetVersion } from './postAssetVersion';
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { PostDraftContext } from './PostDraft';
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
import { restorePostDraft } from './restorePostDraft';
import PostText from './PostText';
import BookMention from 'components/common/BookMention';
import { quoteStyle } from 'components/common/quoteStyle';
import ImageCropModal from 'components/common/ImageCropModal';
import { useLazyQuery } from '@apollo/client';
import { GET_BOOKS, type GetBooks } from 'query/books';
import { useDebouncedOptions } from 'commonComponents/DebounceSelect';
import { apiErrorMessage, instanceAxios, SERVER_ADDRESS } from 'api/instanceAxios';

const bookSuggestionLimit = 10;

type DraftPreview = { content: string; imageUrls: string[] };
export type MentionedBook = {
  id: string;
  title: string;
  coverUrl?: string | null;
  openLibraryCoverId?: number | null;
};

function CoverPreview({ file }: { file: File }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const next = URL.createObjectURL(file);
    setUrl(next);

    return () => URL.revokeObjectURL(next);
  }, [file]);

  return url ? <img src={url} alt="" className="post-cover" /> : null;
}

type PublishedPost = {
  version?: string;
  id: string;
  title?: string;
  preview?: string;
  content: string;
  hasCover?: boolean;
  books?: MentionedBook[];
};

type ComposerProps = {
  onCreated: () => void;
  post?: PublishedPost;
  onClose?: () => void;
};

export default function Composer(props: ComposerProps) {
  const sharedDraft = useContext(PostDraftContext);

  return <ComposerForm key={props.post?.id ?? sharedDraft?.draft.revision} {...props} />;
}

function ComposerForm({ onCreated, post, onClose }: ComposerProps) {
  const sharedDraft = useContext(PostDraftContext);
  const session = post ? undefined : sharedDraft;
  const draft = session?.draft;
  const selection = useRef<Range | null>(null);
  const checking = useRef(false);
  const [checkingImages, setCheckingImages] = useState(false);
  const [imageErrors, setImageErrors] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const editor = useRef<HTMLDivElement | null>(null);
  const originalMarkup = useRef<string>();
  const attachEditor = useCallback(
    (field: HTMLDivElement | null) => {
      // Keep the original image nodes so their File associations survive navigation.
      if (draft && !field && editor.current) draft.nodes = Array.from(editor.current.childNodes);
      if (field && draft?.nodes) {
        field.replaceChildren(...draft.nodes);
        draft.nodes = undefined;
      }

      editor.current = field;
      if (field && post) {
        const structured = restorePostDraft(
          field,
          post.content,
          (SERVER_ADDRESS ?? '') + '/api/feed/posts/' + post.id + '/images/',
          post.version,
          'Убрать иллюстрацию ',
        );
        originalMarkup.current = structured ? field.innerHTML : undefined;
      }
    },
    [post, draft],
  );
  const [keepCover, setKeepCover] = useState(!!post?.hasCover);
  const [title, setTitle] = useState(post?.title ?? draft?.title ?? '');
  const [showPreview, setShowPreview] = useState(draft?.showPreview ?? !!post?.preview);
  const [preview, setPreview] = useState(post?.preview ?? draft?.preview ?? '');
  const [cover, setCover] = useState<File | undefined>(draft?.cover);
  const [coverCandidate, setCoverCandidate] = useState<File>();
  const [pendingImages, setPendingImages] = useState<{
    files: File[];
    index: number;
    accepted: DraftIllustration[];
    insertionPoint: Range | null;
  }>();
  const [error, setError] = useState('');
  const [books, setBooks] = useState<MentionedBook[]>(post?.books ?? draft?.books ?? []);
  const [draftPreview, setDraftPreview] = useState<DraftPreview | null>(null);
  const [open, setOpen] = useState(!!post);
  const [bookPickerOpen, setBookPickerOpen] = useState(false);
  const bookSearch = useRef('');
  const [editing, setEditing] = useState(false);
  const saving = session?.publishing ?? editing;
  const setSaving = session?.setPublishing ?? setEditing;
  const [search, { data }] = useLazyQuery<GetBooks>(GET_BOOKS, { context: { silent: true } });
  const bookOptions = useDebouncedOptions({
    debounceTimeout: 300,
    async fetchOptions(title) {
      const filter = title ? { title: { contains: title } } : undefined;
      const result = await search({
        variables: { skip: 0, take: bookSuggestionLimit + books.length, filter },
      });
      if (result.error || !result.data) throw new Error();

      return result.data.books.items;
    },
    transformToOptions: (items) => items.map((book) => ({ value: book.id, label: book.title })),
  });
  useLayoutEffect(() => {
    if (draft) Object.assign(draft, { title, preview, showPreview, books, cover });
  }, [draft, title, preview, showPreview, books, cover]);

  const checkImages = async (files: File[], forCover: boolean) => {
    if (checking.current || saving || pendingImages) return;
    checking.current = true;
    setCheckingImages(true);
    setImageErrors([]);
    const current = window.getSelection();
    const insertionPoint =
      current?.rangeCount && editor.current?.contains(current.anchorNode)
        ? current.getRangeAt(0).cloneRange()
        : selection.current?.cloneRange();
    const attached = editor.current?.querySelectorAll('[data-post-image]').length ?? 0;
    const accepted: File[] = [];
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
            reason = 'Проверка не завершилась. Попробуйте прикрепить файл ещё раз.';
          }
        }

        if (!reason) {
          if (forCover) {
            setCoverCandidate(file);
          } else {
            accepted.push(file);
          }
        }

        if (reason) errors.push(file.name + ' — ' + reason);
      }

      if (accepted.length)
        setPendingImages({
          files: accepted,
          index: 0,
          accepted: [],
          insertionPoint: insertionPoint ?? null,
        });

      setImageErrors(errors);
    } finally {
      checking.current = false;
      setCheckingImages(false);
    }
  };

  const finishImage = async (file?: File) => {
    if (!pendingImages || checking.current) return;
    checking.current = true;
    setCheckingImages(true);
    const accepted = [...pendingImages.accepted];
    try {
      if (file) {
        try {
          accepted.push(await readIllustration(file));
        } catch {
          setImageErrors((errors) => [
            ...errors,
            file.name + ' — ' + 'Не удалось прочитать файл. Выберите его ещё раз.',
          ]);
        }
      }

      const next = pendingImages.index + 1;
      if (next < pendingImages.files.length)
        setPendingImages({ ...pendingImages, index: next, accepted });
      else {
        if (accepted.length && editor.current)
          selection.current = insertIllustrations(
            editor.current,
            pendingImages.insertionPoint,
            accepted,
            'Убрать ',
          );
        setPendingImages(undefined);
      }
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
      setError('Выделите текст, который хотите оформить как цитату.');
      editor.current?.focus();

      return;
    }

    const contents = range.cloneContents();
    if (contents.querySelector('li,ul,ol')) {
      setError('Выделите текст внутри одного пункта списка, чтобы оформить цитату.');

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
    const {
      images,
      imageOrder,
      partCount,
      hasText,
      content: draftContent,
    } = readPostDraft(editor.current);
    const content =
      post &&
      originalMarkup.current === editor.current?.innerHTML &&
      imageOrder.every((position, index) => position === index)
        ? post.content
        : draftContent;
    if (!title.trim() || !hasText) {
      setDraftPreview(null);
      setError(hasText ? '' : 'Введите текст поста.');

      return;
    }

    if (partCount > 200 || content.length > 30000) {
      setDraftPreview(null);
      setError('Сократите текст или упростите форматирование.');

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
      if (cover) form.append('cover', cover);
      if (post) {
        form.append('version', post.version ?? '');
        imageOrder.forEach((position) => form.append('imageOrder', String(position)));
        form.append('removeCover', String(!keepCover));
      }

      const send = post ? instanceAxios.put : instanceAxios.post;
      const result = await send(post ? '/api/feed/posts/' + post.id : '/api/feed/posts', form, {
        validateStatus: (status) => status === 204 || status === 400 || status === 413,
      });
      if (result.status === 400 || result.status === 413) {
        setDraftPreview(null);
        setError(apiErrorMessage(result.status === 413 ? { errorCode: 4008 } : result.data));

        return;
      }

      session?.clear();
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
      onClose?.();
      onCreated();
    } catch {
      /* API reports the error. */
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {!post && (
        <Button type="primary" disabled={saving} onClick={() => setOpen(true)}>
          Создать пост
        </Button>
      )}
      <ImageCropModal
        file={coverCandidate}
        onCancel={() => setCoverCandidate(undefined)}
        onConfirm={(file) => {
          setCover(file);
          setCoverCandidate(undefined);
        }}
      />
      <ImageCropModal
        key={pendingImages?.index}
        free
        file={pendingImages?.files[pendingImages.index]}
        onCancel={() => void finishImage()}
        onConfirm={(file) => void finishImage(file)}
      />
      <Modal
        destroyOnHidden={!!post}
        title={post ? 'Редактировать пост' : 'Новый пост'}
        width={920}
        className="post-composer"
        open={open}
        onCancel={() => {
          setBookPickerOpen(false);
          setDraftPreview(null);
          setOpen(false);
          onClose?.();
        }}
        closable={!saving && !checkingImages && !pendingImages}
        maskClosable={!saving && !checkingImages && !pendingImages}
        keyboard={!saving && !checkingImages && !pendingImages}
        footer={null}
      >
        <Segmented
          className="post-mode"
          shape="round"
          aria-label={'Режим редактора'}
          value={draftPreview ? 'preview' : 'edit'}
          disabled={saving || checkingImages || !!pendingImages}
          options={[
            { value: 'edit', label: 'Редактор' },
            { value: 'preview', label: 'Предпросмотр' },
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
            <h2>{title.trim() || 'Заголовок'}</h2>
            <PostText content={draftPreview.content} imageUrls={draftPreview.imageUrls} />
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
            help={submitted && !title.trim() ? 'Введите заголовок поста.' : undefined}
          >
            <Input
              className="post-title-input"
              value={title}
              disabled={saving}
              maxLength={200}
              required
              aria-label={'Заголовок поста'}
              placeholder={'Заголовок'}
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
              ref={attachEditor}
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
              aria-label={'Текст поста'}
              aria-multiline="true"
              aria-disabled={saving}
              suppressContentEditableWarning
              className="post-body-input"
              aria-required="true"
              data-placeholder={'Начните писать пост…'}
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
                aria-label={'Заголовок'}
              >
                H
              </Button>
              <Button
                disabled={saving}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => document.execCommand('bold')}
                aria-label={'Жирный'}
              >
                <b>B</b>
              </Button>
              <Button
                disabled={saving}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => document.execCommand('italic')}
                aria-label={'Курсив'}
              >
                <i>I</i>
              </Button>
              {[
                {
                  command: 'insertOrderedList',
                  label: 'Нумерованный список',
                  icon: <OrderedListOutlined />,
                },
                {
                  command: 'insertUnorderedList',
                  label: 'Маркированный список',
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
                disabled={saving || checkingImages || !!pendingImages}
                beforeUpload={(file, batch) => {
                  if (file === batch[0]) void checkImages(batch, false);

                  return Upload.LIST_IGNORE;
                }}
              >
                <Button
                  icon={<PictureOutlined />}
                  disabled={saving || checkingImages || !!pendingImages}
                >
                  {'Вставить изображения'}
                </Button>
              </Upload>
              <Button
                disabled={saving}
                icon={<CommentOutlined aria-hidden="true" />}
                onMouseDown={(event) => event.preventDefault()}
                onClick={quoteSelection}
              >
                {'Цитата'}
              </Button>
            </Space>
            <Typography.Text type="secondary" className="post-quote-hint">
              {'Enter в конце цитаты — обычный абзац. Shift+Enter — новая строка внутри цитаты.'}
            </Typography.Text>
          </Card>
          {error && <Alert role="alert" type="error" showIcon message={error} />}
          <section className="post-feed-settings">
            <Checkbox
              checked={showPreview}
              disabled={saving}
              onChange={(event) => setShowPreview(event.target.checked)}
            >
              {'Добавить анонс для ленты'}
            </Checkbox>
            {showPreview && (
              <Form.Item layout="vertical" label={'Анонс для ленты'} htmlFor="post-preview">
                <Input.TextArea
                  id="post-preview"
                  aria-label={'Анонс для ленты'}
                  rows={2}
                  maxLength={500}
                  value={preview}
                  disabled={saving}
                  placeholder={'Если пост не поместится в ленте, читатели увидят этот анонс'}
                  onChange={(event) => setPreview(event.target.value)}
                />
              </Form.Item>
            )}
            <div className="post-image-picker">
              <Upload
                showUploadList={false}
                disabled={saving || checkingImages || !!pendingImages}
                beforeUpload={(file) => {
                  void checkImages([file], true);

                  return Upload.LIST_IGNORE;
                }}
              >
                <Button
                  icon={<PictureOutlined />}
                  disabled={saving || checkingImages || !!pendingImages}
                >
                  {cover || keepCover ? 'Заменить обложку анонса' : 'Добавить обложку анонса'}
                </Button>
              </Upload>
              {(cover || keepCover) && (
                <div className="post-cover-preview">
                  {cover ? (
                    <CoverPreview file={cover} />
                  ) : (
                    <img
                      className="post-cover"
                      alt=""
                      src={
                        (SERVER_ADDRESS ?? '') +
                        '/api/feed/posts/' +
                        post?.id +
                        '/cover' +
                        postAssetVersion(post?.version)
                      }
                    />
                  )}
                  <Button
                    size="small"
                    disabled={saving || checkingImages || !!pendingImages}
                    onClick={() => {
                      setCover(undefined);
                      setKeepCover(false);
                    }}
                  >
                    {'Убрать обложку'}
                  </Button>
                </div>
              )}
              {checkingImages && (
                <Typography.Text role="status">{'Проверяем изображения…'}</Typography.Text>
              )}
              <span className="post-field-hint">
                {
                  'Одна обложка для ленты и до 20 изображений в тексте. PNG или JPG, до 5 МБ каждый.'
                }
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
              onSearch={(title) => {
                bookSearch.current = title;
                if (bookPickerOpen) bookOptions.onSearch(title);
              }}
              notFoundContent={bookOptions.notFoundContent ?? 'Книги не найдены'}
              options={bookOptions.options
                .filter((option) => !books.some((book) => book.id === option.value))
                .slice(0, bookSuggestionLimit)}
              open={bookPickerOpen}
              onOpenChange={(open) => {
                setBookPickerOpen(open);
                if (open) bookOptions.onSearch(bookSearch.current);
              }}
              onBlur={() => {
                bookSearch.current = '';
              }}
              onSelect={() => {
                bookSearch.current = '';
                setBookPickerOpen(false);
              }}
              labelInValue
              value={books.map((book) => ({ value: book.id, label: book.title }))}
              onChange={(selected: { value: string; label: string }[]) => {
                const options: MentionedBook[] = [...books, ...(data?.books?.items ?? [])];
                setBooks(
                  selected.map(
                    ({ value, label }) =>
                      options.find((book) => book.id === value) ?? { id: value, title: label },
                  ),
                );
              }}
              placeholder={'Упомянуть книги'}
              aria-label={'Упомянуть книги'}
              style={{ minWidth: 230, maxWidth: '100%' }}
            />
          )}
          <Button
            type="primary"
            loading={saving}
            disabled={checkingImages || !!pendingImages}
            onClick={submit}
          >
            {post ? 'Сохранить' : 'Опубликовать'}
          </Button>
        </Space>
      </Modal>
    </>
  );
}
