import { translate, useLanguage } from 'app/language';
import React, { useState } from 'react';
import { Alert, Button, Checkbox, Modal, Upload } from 'antd';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { userSelectors, useAppSelector } from 'store';
import { readerApi } from 'components/reader/api';

const AddActiveBook: React.FC<{
  bookId: string;
  onAddActiveBookSuccess?: () => void;
  buttonLabel?: string;
}> = ({ bookId, onAddActiveBookSuccess, buttonLabel }) => {
  useLanguage();
  const [open, setOpen] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [uploadResult, setUploadResult] = useState<'success' | 'error' | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = useAppSelector(userSelectors.isAuthenticated);
  const close = () => {
    if (busy) return;
    setOpen(false);
    setCompleted(false);
    setFile(null);
    setError('');
    setCreatedId(null);
    setUploadResult(null);
    if (createdId) onAddActiveBookSuccess?.();
  };

  const submit = async () => {
    if (busy) return;
    if (
      !completed &&
      (!file || !/\.(pdf|epub)$/i.test(file.name) || file.size <= 0 || file.size > 50 * 1024 * 1024)
    ) {
      setError(translate('Choose a PDF or EPUB file up to 50 MB.'));

      return;
    }

    setBusy(true);
    setError('');
    try {
      const result = completed
        ? await readerApi.completed(bookId)
        : await readerApi.create(bookId, file!);
      setCreatedId(result.activeBookId);
      setUploadResult('success');
    } catch {
      setUploadResult('error');
      setError(
        translate(
          completed ? 'Could not add the book. Try again.' : 'File upload failed. Try again.',
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        shape="round"
        type={isAuthenticated ? 'primary' : 'default'}
        onClick={() => {
          if (!isAuthenticated)
            navigate('/login', { state: { returnTo: location.pathname + location.search } });
          else setOpen(true);
        }}
      >
        {translate(isAuthenticated ? (buttonLabel ?? 'Add to my books') : 'Sign in to add')}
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
              <Button type="primary" loading={busy} onClick={() => void submit()}>
                {translate(uploadResult === 'error' && !completed ? 'Retry upload' : 'Add book')}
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
                    completed ? 'Book added as read.' : 'File uploaded successfully.',
                  )}
                />
                {!completed && (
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
          <>
            <Checkbox
              disabled={busy}
              checked={completed}
              onChange={(event) => {
                setCompleted(event.target.checked);
                setError('');
                setUploadResult(null);
              }}
            >
              {translate('Already read')}
            </Checkbox>
            {completed && (
              <p>{translate('The book will be marked as finished without uploading a file.')}</p>
            )}
            {!completed && (
              <>
                <p>
                  {translate(
                    'To track reading, upload a PDF or EPUB file up to 50 MB. Select Already read to add a finished book without a file.',
                  )}
                </p>
                <Upload
                  accept=".pdf,.epub"
                  showUploadList={false}
                  beforeUpload={(selected) => {
                    setFile(selected);
                    setError('');

                    return false;
                  }}
                >
                  <Button>{translate('Book file')}</Button>
                </Upload>
                {file && <p>{file.name}</p>}
              </>
            )}
            {error && <Alert type="error" showIcon message={error} />}
          </>
        )}
      </Modal>
    </>
  );
};

export default AddActiveBook;
