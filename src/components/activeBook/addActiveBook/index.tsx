import { translate } from 'app/language';
import { bookActionReturnTo, takeBookAction } from 'components/books/bookActionReturn';
import React, { useEffect, useState } from 'react';
import { PlusOutlined, UploadOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Input, Modal, Segmented, Typography, Upload } from 'antd';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { userSelectors, useAppSelector } from 'store';
import { readerApi } from 'components/reader/api';
import ShelfPicker from './ShelfPicker';
import styles from './index.module.css';

const AddActiveBook: React.FC<{
  bookId: string;
  onAddActiveBookSuccess?: () => void;
  buttonLabel?: string;
  compactTitle?: string;
}> = ({ bookId, onAddActiveBookSuccess, buttonLabel, compactTitle }) => {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'file' | 'paper' | 'completed'>('file');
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
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = useAppSelector(userSelectors.isAuthenticated);
  useEffect(() => {
    if (!isAuthenticated || !takeBookAction(bookId, 'read', location.hash)) return;
    setMode('paper');
    setOpen(true);
    navigate(location.pathname + location.search, { replace: true });
  }, [bookId, isAuthenticated, location.hash, location.pathname, location.search, navigate]);

  const close = () => {
    if (busy) return;
    setOpen(false);
    setMode('file');
    setTotalPages('');
    setCurrentPage('0');
    setFile(null);
    setShelfIds([]);
    setError('');
    setCreatedId(null);
    setUploadResult(null);
    if (createdId) onAddActiveBookSuccess?.();
  };

  const submit = async () => {
    if (busy) return;
    if (
      mode === 'file' &&
      (!file || !/\.(pdf|epub)$/i.test(file.name) || file.size <= 0 || file.size > 50 * 1024 * 1024)
    ) {
      setError(translate('Choose a PDF or EPUB file up to 50 MB.'));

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
            : await readerApi.create(bookId, file!, shelfIds);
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

  const label = translate(isAuthenticated ? (buttonLabel ?? 'Add to my books') : 'Sign in to add');

  return (
    <>
      <Button
        shape={compactTitle ? 'circle' : 'round'}
        type={isAuthenticated && !compactTitle ? 'primary' : 'default'}
        icon={compactTitle ? <PlusOutlined aria-hidden /> : undefined}
        aria-label={compactTitle ? `${label} · ${compactTitle}` : undefined}
        title={compactTitle ? label : undefined}
        onClick={() => {
          if (!isAuthenticated)
            navigate('/login', { state: { returnTo: bookActionReturnTo(bookId, 'read') } });
          else setOpen(true);
        }}
      >
        {!compactTitle && label}
      </Button>
      <Modal
        title={translate('Add active book')}
        open={open}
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
                  uploadResult === 'error' && mode === 'file' ? 'Retry upload' : 'Add book',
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
                    <Link to={`/reader/${createdId}`} target="_blank" rel="noopener noreferrer">
                      {translate('Open book')}
                    </Link>
                  </p>
                )}
              </>
            )}
          </>
        ) : (
          <Flex vertical gap="middle">
            <Segmented<typeof mode>
              className={styles.format}
              shape="round"
              aria-label={translate('Reading format')}
              value={mode}
              disabled={busy}
              options={[
                { value: 'file', label: translate('File') },
                { value: 'paper', label: translate('On paper') },
                { value: 'completed', label: translate('Completed') },
              ]}
              onChange={(value) => {
                setMode(value);
                setError('');
                setUploadResult(null);
              }}
            />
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
                  accept=".pdf,.epub"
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
                  {file ? file.name : translate('PDF, EPUB up to 50 MB')}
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
    </>
  );
};

export default AddActiveBook;
