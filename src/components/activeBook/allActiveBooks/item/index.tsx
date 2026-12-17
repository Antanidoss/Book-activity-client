import BookDiary from 'components/diary/BookDiary';
import type { DiaryEntry } from 'components/diary/api';
import { TimerButton } from 'components/readingTimer';
import { ShelfButton } from 'components/shelves';
import { translate } from 'app/language';
import { Button, Dropdown, Modal, Progress, Space, message } from 'antd';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CommentOutlined,
  DeleteOutlined,
  EllipsisOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { GetActiveBooksItem } from 'query';
import { activeBookApi, isBadStatusCode } from 'api';
import AddBookOpinion from '../../../bookOpinion/addBookOpinion';
import BookOpinionView from '../../../bookOpinion/bookOpinionView';
import BookNotes from './BookNotes';
import PrivateNotes from './PrivateNotes';
import PaperProgress from './PaperProgress';
import BookCard from '../BookCard';
import styles from './index.module.css';
import { readerApi } from 'components/reader/api';

const ActiveBookForList: React.FC<{
  activeBook: GetActiveBooksItem;
  entry?: DiaryEntry;
  today?: string;
  refreshBooks: () => void;
  refreshVersion?: number;
}> = ({ activeBook, refreshBooks, refreshVersion, entry, today }) => {
  const [activeBookState, setActiveBook] = useState(activeBook);
  const [hasFile, setHasFile] = useState<boolean | null>(null);
  const [fileError, setFileError] = useState('');
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [notesOpen, setNotesOpen] = useState(false);
  const fileCheck = useRef(0);

  useEffect(() => {
    const checks = fileCheck;
    const check = ++checks.current;
    setFileError('');
    if (activeBook.paperPageCount != null) {
      setHasFile(null);

      return;
    }

    readerApi
      .state(activeBook.id)
      .then((state) => {
        if (checks.current === check) setHasFile(!!state);
      })
      .catch(() => {
        if (checks.current === check) setFileError('Could not check the book file.');
      });

    return () => {
      checks.current++;
    };
  }, [activeBook.id, activeBook.paperPageCount, attempt, refreshVersion]);

  useEffect(() => {
    setActiveBook(activeBook);
  }, [activeBook]);

  const onClickRemoveActiveBook = useCallback(() => {
    return activeBookApi.removeActiveBook(activeBookState.id).then((res) => {
      if (isBadStatusCode(res.status)) {
        message.error(translate('The active book could not be deleted, please try again'), 6);
      } else {
        refreshBooks();
        message.success(translate('Active book has been successfully deleted'), 6);
      }
    });
  }, [activeBookState.id, refreshBooks]);

  const onAddBookOpinion = () => {
    setActiveBook({
      ...activeBookState,
      book: {
        ...activeBookState.book,
        hasOpinion: true,
      },
    });
  };

  const fraction = activeBookState.readingFraction ?? 0;
  const progressPercent = fraction >= 1 ? 100 : Math.min(99, Math.round(fraction * 100));

  const actionItems = [
    {
      key: 'notes',
      onClick: () => setNotesOpen(true),
      label: (
        <Space size={8}>
          <FileTextOutlined aria-hidden />
          {translate('View private notes')}
        </Space>
      ),
    },
    {
      key: '2',
      onClick: () =>
        Modal.confirm({
          title: `${translate('Remove')} ${activeBookState.book.title}?`,
          content: translate(
            'Your reading progress and its history will be removed. Notes may also be affected.',
          ),
          okText: translate('Remove'),
          cancelText: translate('Cancel'),
          okButtonProps: { danger: true },
          onOk: onClickRemoveActiveBook,
        }),
      label: (
        <Space size={8}>
          <DeleteOutlined />
          {translate('Remove')}
        </Space>
      ),
    },
    activeBookState.book.hasOpinion
      ? {
          key: '3',
          label: (
            <BookOpinionView
              onChanged={refreshBooks}
              trigger={
                <Space size={8}>
                  <CommentOutlined />
                  {translate('View review')}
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
                  <CommentOutlined />
                  {translate('Add review')}
                </Space>
              }
              bookId={activeBook.book.id}
            />
          ),
        },
  ];

  return (
    <>
      <PrivateNotes
        activeBookId={activeBookState.id}
        open={notesOpen}
        onClose={() => setNotesOpen(false)}
      />
      <BookCard book={activeBookState.book}>
        <div className={styles.progressRow}>
          <Progress percent={progressPercent} style={{ flex: 1, marginBottom: 0 }} />
          <Dropdown menu={{ items: actionItems }} trigger={['click']}>
            <Button aria-label={translate('More book actions')} icon={<EllipsisOutlined />} />
          </Dropdown>
        </div>

        {entry && today && (
          <BookDiary
            key={`diary-${entry.number}`}
            entry={entry}
            today={today}
            fraction={fraction}
            refresh={refreshBooks}
          />
        )}
        <Space wrap>
          {fraction < 1 && <TimerButton activeBookId={activeBookState.id} />}
          <ShelfButton bookId={activeBookState.book.id} />
        </Space>
        {activeBookState.paperPageCount != null && (
          <PaperProgress
            key={`paper-${entry?.number ?? 1}`}
            id={activeBookState.id}
            total={activeBookState.paperPageCount}
            page={Math.round(activeBookState.readingFraction * activeBookState.paperPageCount)}
            timeOfUpdate={activeBookState.timeOfUpdate}
            refresh={refreshBooks}
          />
        )}
        {hasFile === true && (
          <Link to={`/reader/${activeBookState.id}`} target="_blank" rel="noopener noreferrer">
            <Button>{translate('Read', 'Read (action)')}</Button>
          </Link>
        )}
        {hasFile === false && (
          <div>
            <Button
              loading={busy}
              disabled={busy}
              onClick={() => document.getElementById(`book-file-${activeBookState.id}`)?.click()}
            >
              {translate('Add book file')}
            </Button>
            <input
              id={`book-file-${activeBookState.id}`}
              aria-label={translate('Add book file')}
              type="file"
              accept=".pdf,.epub"
              hidden
              onChange={async (event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                if (
                  !/\.(pdf|epub)$/i.test(file.name) ||
                  file.size <= 0 ||
                  file.size > 50 * 1024 * 1024
                ) {
                  setFileError('Choose a PDF or EPUB file up to 50 MB.');

                  return;
                }

                setBusy(true);
                setFileError('');
                try {
                  await readerApi.upload(activeBookState.id, file);
                  fileCheck.current++;
                  setHasFile(true);
                } catch {
                  setFileError('Upload failed. Check the file and try again.');
                } finally {
                  setBusy(false);
                }
              }}
            />
          </div>
        )}
        {fileError && (
          <div role="alert">
            {translate(fileError)}{' '}
            {hasFile === null && (
              <Button onClick={() => setAttempt((value) => value + 1)}>
                {translate('Try again')}
              </Button>
            )}
          </div>
        )}
        <BookNotes activeBookId={activeBookState.id} />
      </BookCard>
    </>
  );
};

export default ActiveBookForList;
