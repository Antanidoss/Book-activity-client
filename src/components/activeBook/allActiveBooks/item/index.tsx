import { translate, useLanguage } from 'app/language';
import { Button, Card, Col, Dropdown, Modal, Progress, Space, Typography, message } from 'antd';
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CommentOutlined,
  DeleteOutlined,
  EllipsisOutlined,
  FileTextOutlined,
  PushpinOutlined,
} from '@ant-design/icons';
import { GetActiveBooksItem } from 'query';
import { activeBookApi, isBadStatusCode } from 'api';
import AddBookOpinion from '../../../bookOpinion/addBookOpinion';
import BookOpinionView from '../../../bookOpinion/bookOpinionView';
import AddBookNote from './addBookNote';
import BookNotes from './BookNotes';
import PrivateNotes from './PrivateNotes';
import { ROUT_PAGE_NAME } from 'common';
import styles from './index.module.css';
import { readerApi } from 'components/reader/api';

const { Title } = Typography;

const ActiveBookForList: React.FC<{
  activeBook: GetActiveBooksItem;
  onRemoveActiveBook: (activeBookId: string) => void;
}> = ({ activeBook, onRemoveActiveBook }) => {
  useLanguage();
  const [activeBookState, setActiveBook] = useState(activeBook);
  const [hasFile, setHasFile] = useState<boolean | null>(null);
  const [fileError, setFileError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [notesOpen, setNotesOpen] = useState(false);

  useEffect(() => {
    let active = true;
    setHasFile(null); setFileError('');
    readerApi.state(activeBook.id).then(state => { if (active) setHasFile(!!state); }).catch(() => { if (active) setFileError('Could not check the book file.'); });
    return () => { active = false; };
  }, [activeBook.id, attempt]);

  useEffect(() => { setActiveBook(activeBook); }, [activeBook]);

  const onClickRemoveActiveBook = useCallback(() => {
    return activeBookApi.removeActiveBook(activeBookState.id).then((res) => {
      if (isBadStatusCode(res.status)) {
        message.error(translate("The active book could not be deleted, please try again"), 6);
      } else {
        onRemoveActiveBook(activeBookState.id);
        message.success(translate("Active book has been successfully deleted"), 6);
      }
    });
  }, [activeBookState.id, onRemoveActiveBook]);

  const onAddBookOpinion = () => {
    setActiveBook({
      ...activeBookState,
      book: {
        ...activeBookState.book,
        hasOpinion: true,
      },
    });
  };

  const progressPercent = Math.round((activeBookState.readingFraction ?? 0) * 100);

  const actionItems = [
    {
      key: 'notes',
      onClick: () => setNotesOpen(true),
      label: <Space size={8}><FileTextOutlined aria-hidden />{translate('View private notes')}</Space>,
    },
    {
      key: '2',
      onClick: () =>
        Modal.confirm({
          title: `${translate('Remove')} ${activeBookState.book.title}?`,
          content:
            translate('Your reading progress and its history will be removed. Notes may also be affected.'),
          okText: translate('Remove'),
          cancelText: translate('Cancel'),
          okButtonProps: { danger: true },
          onOk: onClickRemoveActiveBook,
        }),
      label: (
        <Space size={8}>
          <DeleteOutlined />{translate("Remove")}
        </Space>
      ),
    },
    activeBookState.book.hasOpinion
      ? {
          key: '3',
          label: (
            <BookOpinionView
              trigger={
                <Space size={8}>
                  <CommentOutlined />{translate("View review")}
                </Space>
              }
              bookId={activeBook.book.id}
            />
          ),
        }
      : {
          key: '4',
          label: (
            <AddBookOpinion
              onAddBookOpinion={onAddBookOpinion}
              trigger={
                <Space size={8}>
                  <CommentOutlined />{translate("Add review")}
                </Space>
              }
              bookId={activeBook.book.id}
            />
          ),
        },
    {
      key: '5',
      label: (
        <AddBookNote
          publicQuote
          trigger={
            <Space size={8}>
              <PushpinOutlined />{translate("Publish quote")}
            </Space>
          }
          activeBookId={activeBookState.id}
        />
      ),
    },
  ];

  return (
    <Col xs={24} sm={12} xl={8}>
      <PrivateNotes activeBookId={activeBookState.id} open={notesOpen} onClose={() => setNotesOpen(false)} />
      <Card
        className={styles.card}
        cover={
          <Link
            to={`${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${activeBookState.book.id}`}
            className={styles.coverLink}
          >
            <img
              className={styles.cover}
              src={`data:image/png;base64,${activeBookState.book.imageDataBase64}`}
              alt={activeBookState.book.title}
            />
          </Link>
        }
      >
        <Space direction="vertical" size={18} style={{ width: '100%' }}>
          <Link to={`${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${activeBookState.book.id}`}>
            <Title level={4} ellipsis={{ rows: 2 }} className={styles.title}>
              {activeBookState.book.title}
            </Title>
          </Link>

          <div className={styles.progressRow}>
            <Progress percent={progressPercent} style={{ flex: 1, marginBottom: 0 }} />
            <Dropdown menu={{ items: actionItems }} trigger={['click']}>
              <Button aria-label={translate("More book actions")} icon={<EllipsisOutlined />} />
            </Dropdown>
          </div>

          {hasFile === true && <Link to={`/reader/${activeBookState.id}`} target="_blank" rel="noopener noreferrer"><Button>{translate('Open reader')}</Button></Link>}
          {hasFile === false && <div><Button loading={busy} disabled={busy} onClick={() => document.getElementById(`book-file-${activeBookState.id}`)?.click()}>{translate('Add book file')}</Button>
            <input id={`book-file-${activeBookState.id}`} aria-label={translate('Add book file')} type="file" accept=".pdf,.epub" hidden onChange={async event => {
              const file = event.target.files?.[0]; event.target.value = '';
              if (!file) return;
              if (!/\.(pdf|epub)$/i.test(file.name) || file.size <= 0 || file.size > 50 * 1024 * 1024) { setFileError('Choose a PDF or EPUB file up to 50 MB.'); return; }
              setBusy(true); setFileError('');
              try { await readerApi.upload(activeBookState.id, file); setHasFile(true); }
              catch { setFileError('Upload failed. Check the file and try again.'); }
              finally { setBusy(false); }
            }} /></div>}
          {fileError && <div role="alert">{translate(fileError)} {hasFile === null && <Button onClick={() => setAttempt(value => value + 1)}>{translate('Try again')}</Button>}</div>}
          <BookNotes activeBookId={activeBookState.id} />
        </Space>
      </Card>
    </Col>
  );
};

export default ActiveBookForList;
