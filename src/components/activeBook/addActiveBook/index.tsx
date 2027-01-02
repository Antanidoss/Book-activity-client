import { translate } from 'app/language';
import { bookActionReturnTo, takeBookAction } from 'components/books/bookActionReturn';
import React, { useEffect, useState } from 'react';
import { PlusOutlined, UploadOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Input, Modal, Radio, Typography, Upload } from 'antd';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { userSelectors, useAppSelector } from 'store';
import { readerApi } from 'components/reader/api';
import { bookFileAccept, isBookFile } from 'components/reader/bookFile';
import ShelfPicker from './ShelfPicker';
import styles from './index.module.css';

type StartMode = 'file' | 'paper' | 'public';

const AddActiveBook: React.FC<{
  bookId: string;
  onAddActiveBookSuccess?: () => void;
  buttonLabel?: string;
  compactTitle?: string;
  available?: boolean;
}> = ({ bookId, onAddActiveBookSuccess, buttonLabel, compactTitle, available }) => {
  const [initialMode, setInitialMode] = useState<StartMode>();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = useAppSelector(userSelectors.isAuthenticated);
  useEffect(() => {
    if (!isAuthenticated || !takeBookAction(bookId, 'read', location.hash)) return;
    setInitialMode(available ? 'public' : 'paper');
    navigate(location.pathname + location.search, { replace: true });
  }, [
    available,
    bookId,
    isAuthenticated,
    location.hash,
    location.pathname,
    location.search,
    navigate,
  ]);

  const label = translate(
    available
      ? isAuthenticated
        ? 'Read now'
        : 'Sign in to read'
      : isAuthenticated
        ? (buttonLabel ?? 'Add to my books')
        : 'Sign in to add',
  );
  const show = () => {
    if (!isAuthenticated)
      navigate('/login', { state: { returnTo: bookActionReturnTo(bookId, 'read') } });
    else setInitialMode(available ? 'public' : 'file');
  };

  return (
    <>
      {compactTitle ? (
        <button
          type="button"
          aria-label={`${label} · ${compactTitle}`}
          title={label}
          onClick={show}
        >
          <PlusOutlined aria-hidden />
        </button>
      ) : (
        <Button shape="round" type={isAuthenticated ? 'primary' : 'default'} onClick={show}>
          {label}
        </Button>
      )}
      {initialMode && (
        <AddBookDialog
          bookId={bookId}
          initialMode={initialMode}
          onAdded={onAddActiveBookSuccess}
          afterClose={() => setInitialMode(undefined)}
        />
      )}
    </>
  );
};

function AddBookDialog({
  bookId,
  initialMode,
  onAdded,
  afterClose,
}: {
  bookId: string;
  initialMode: StartMode;
  onAdded?: () => void;
  afterClose: () => void;
}) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(true);
  const [mode, setMode] = useState<StartMode | 'completed'>(initialMode);
  const [totalPages, setTotalPages] = useState('');
  const [currentPage, setCurrentPage] = useState('0');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [shelfIds, setShelfIds] = useState<string[]>([]);
  const [creatingShelf, setCreatingShelf] = useState(false);
  const [addingBook, setAddingBook] = useState(false);
  const busy = creatingShelf || addingBook;
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<'success' | 'error' | null>(null);

  const close = () => {
    if (busy || !open) return;
    setOpen(false);
    if (createdId) onAdded?.();
  };

  const submit = async () => {
    if (busy) return;
    if (mode === 'file' && (!file || !isBookFile(file))) {
      setError(translate('Choose a PDF, EPUB or FB2 file up to 50 MB.'));

      return;
    }

    const total = Number(totalPages);
    const page = Number(currentPage);
    if (
      mode === 'paper' &&
      (!Number.isInteger(total) ||
        total <= 0 ||
        total > 2147483647 ||
        !Number.isInteger(page) ||
        page < 0 ||
        page > total)
    ) {
      setError(
        translate('Enter a positive page count and a whole page number from zero to the total.'),
      );

      return;
    }

    setAddingBook(true);
    setError('');
    try {
      const result =
        mode === 'paper'
          ? await readerApi.paper(bookId, total, page, shelfIds)
          : mode === 'completed'
            ? await readerApi.completed(bookId, shelfIds)
            : mode === 'public'
              ? await readerApi.publicEdition(bookId, shelfIds)
              : await readerApi.create(bookId, file!, shelfIds);
      if (mode === 'public') {
        onAdded?.();
        setOpen(false);
        navigate(`/reader/${result.activeBookId}`);

        return;
      }

      setCreatedId(result.activeBookId);
      setUploadResult('success');
    } catch {
      setUploadResult('error');
      setError(
        translate(
          mode !== 'file' ? 'Could not add the book. Try again.' : 'File upload failed. Try again.',
        ),
      );
    } finally {
      setAddingBook(false);
    }
  };

  return (
    <Modal
      title={translate('Add active book')}
      open={open}
      afterClose={afterClose}
      onCancel={close}
      closable={!busy}
      maskClosable={!busy}
      keyboard={!busy}
      footer={
        createdId ? (
          <Button onClick={close}>{translate('Close')}</Button>
        ) : (
          <>
            <Button onClick={close} disabled={busy}>
              {translate('Cancel')}
            </Button>
            <Button
              type="primary"
              loading={addingBook}
              disabled={creatingShelf}
              onClick={() => void submit()}
            >
              {translate(
                mode === 'public'
                  ? 'Read now'
                  : uploadResult === 'error' && mode === 'file'
                    ? 'Retry upload'
                    : 'Add book',
              )}
            </Button>
          </>
        )
      }
    >
      {createdId ? (
        <>
          {uploadResult === 'success' && (
            <>
              <Alert
                type="success"
                showIcon
                message={translate(
                  mode === 'paper'
                    ? 'Book added'
                    : mode === 'completed'
                      ? 'Book added as read.'
                      : 'File uploaded successfully.',
                )}
              />
              {mode === 'file' && (
                <p>
                  <Link to={`/reader/${createdId}`}>{translate('Open book')}</Link>
                </p>
              )}
            </>
          )}
        </>
      ) : (
        <Flex vertical gap="middle">
          <div role="radiogroup" aria-label={translate('Reading format')}>
            <Radio.Group
              className={styles.format}
              value={mode}
              disabled={busy}
              options={[
                ...(initialMode === 'public'
                  ? [{ value: 'public', label: translate('Read on site') }]
                  : []),
                { value: 'file', label: translate('Upload file') },
                { value: 'paper', label: translate('Read independently') },
                { value: 'completed', label: translate('Completed') },
              ]}
              onChange={({ target }) => {
                setMode(target.value);
                setError('');
                setUploadResult(null);
              }}
            />
          </div>
          {mode === 'public' && <Typography.Text>{translate('No file needed')}</Typography.Text>}
          {mode === 'paper' && (
            <Flex vertical gap="small">
              <label>
                {translate('Total number pages')}
                <Input
                  type="number"
                  min={1}
                  step={1}
                  value={totalPages}
                  disabled={busy}
                  onChange={(event) => setTotalPages(event.target.value)}
                />
              </label>
              <label>
                {translate('Current page')}
                <Input
                  type="number"
                  min={0}
                  max={Number(totalPages) || undefined}
                  step={1}
                  value={currentPage}
                  disabled={busy}
                  onChange={(event) => setCurrentPage(event.target.value)}
                />
              </label>
            </Flex>
          )}
          {mode === 'file' && (
            <Flex align="center" gap="small" wrap>
              <Upload
                accept={bookFileAccept}
                disabled={busy}
                showUploadList={false}
                beforeUpload={(selected) => {
                  setFile(selected);
                  setError('');

                  return false;
                }}
              >
                <Button icon={<UploadOutlined aria-hidden />} disabled={busy}>
                  {translate('Choose file')}
                </Button>
              </Upload>
              <Typography.Text type="secondary" style={{ overflowWrap: 'anywhere' }}>
                {file ? file.name : translate('PDF, EPUB, FB2 up to 50 MB')}
              </Typography.Text>
            </Flex>
          )}
          {open && (
            <ShelfPicker
              bookId={bookId}
              value={shelfIds}
              onChange={setShelfIds}
              busy={busy}
              onCreating={setCreatingShelf}
            />
          )}
          {error && <Alert type="error" showIcon message={error} />}
        </Flex>
      )}
    </Modal>
  );
}

export default AddActiveBook;
