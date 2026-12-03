import React, { useState } from 'react';
import { Alert, Button, Modal } from 'antd';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { userSelectors, useAppSelector } from 'store';
import { readerApi } from 'components/reader/api';

const AddActiveBook: React.FC<{ bookId: string; onAddActiveBookSuccess?: () => void }> = ({ bookId, onAddActiveBookSuccess }) => {
  const [open, setOpen] = useState(false);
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
    setOpen(false); setFile(null); setError(''); setCreatedId(null); setUploadResult(null);
    if (createdId) onAddActiveBookSuccess?.();
  };
  const submit = async () => {
    if (busy) return;
    if (!file || !/\.(pdf|epub)$/i.test(file.name) || file.size <= 0 || file.size > 50 * 1024 * 1024) { setError('Choose a PDF or EPUB file up to 50 MB.'); return; }
    setBusy(true); setError('');
    try {
      const result = await readerApi.create(bookId, file);
      setCreatedId(result.activeBookId); setUploadResult('success');
    } catch { setUploadResult('error'); setError('File upload failed. Try again.'); }
    finally { setBusy(false); }
  };
  return <>
    <Button shape="round" type="primary" onClick={() => { if (!isAuthenticated) navigate('/login', { state: { returnTo: location.pathname + location.search } }); else setOpen(true); }}>
      {isAuthenticated ? 'Add to my books' : 'Sign in to add'}
    </Button>
    <Modal title="Add active book" open={open} onCancel={close} closable={!busy} maskClosable={!busy} keyboard={!busy}
      footer={createdId ? <Button onClick={close}>Close</Button> : <><Button onClick={close} disabled={busy}>Cancel</Button><Button type="primary" loading={busy} onClick={() => void submit()}>{uploadResult === 'error' ? 'Retry upload' : 'Add book'}</Button></>}>
      {createdId ? <>
        {uploadResult === 'success' && <><Alert type="success" showIcon message="File uploaded successfully." /><p><Link to={`/reader/${createdId}`} target="_blank" rel="noopener noreferrer">Open book</Link></p></>}

      </> : <>
        <p>Choose a PDF or EPUB file to add this book.</p>
        <label>Book file <input type="file" accept=".pdf,.epub" onChange={event => { setFile(event.target.files?.[0] ?? null); setError(''); }} /></label>
        {error && <Alert type="error" showIcon message={error} />}
      </>}
    </Modal>
  </>;
};
export default AddActiveBook;
