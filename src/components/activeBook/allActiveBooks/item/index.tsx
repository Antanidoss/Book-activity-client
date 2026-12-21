import ReadingFeedback from 'components/dna/ReadingFeedback';
import BookDiary, { type DiaryDialog } from 'components/diary/BookDiary';
import type { DiaryEntry } from 'components/diary/api';
import { TimerButton } from 'components/readingTimer';
import { ShelfModal } from 'components/shelves';
import { translate } from 'app/language';
import { Button, Dropdown, Modal, Progress, message } from 'antd';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CalendarOutlined,
  CommentOutlined,
  EditOutlined,
  FolderOpenOutlined,
  HistoryOutlined,
  ReadOutlined,
  RedoOutlined,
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
  const [dialog, setDialog] = useState<
    | { kind: DiaryDialog; number: number }
    | 'notes'
    | 'quotes'
    | 'shelves'
    | 'page'
    | 'review'
    | 'feedback'
  >();
  const close = () => setDialog(undefined);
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

  const { id, book, paperPageCount: total, timeOfUpdate } = activeBookState;
  const page = total == null ? 0 : Math.round(fraction * total);
  const actionItems = [
    entry &&
      !!today &&
      (fraction < 1
        ? {
            key: 'plan',
            icon: <CalendarOutlined aria-hidden />,
            label: translate(entry.deadline ? 'Change date' : 'Finish by'),
            onClick: () => setDialog({ kind: 'plan', number: entry.number }),
          }
        : {
            key: 'restart',
            icon: <RedoOutlined aria-hidden />,
            label: translate('Read again'),
            onClick: () => setDialog({ kind: 'restart', number: entry.number }),
          }),
    entry &&
      !!today &&
      (fraction >= 1 || entry.number > 1) && {
        key: 'history',
        icon: <HistoryOutlined aria-hidden />,
        label: translate('Reading history'),
        onClick: () => setDialog({ kind: 'history', number: entry.number }),
      },
    {
      key: 'shelves',
      icon: <FolderOpenOutlined aria-hidden />,
      label: translate('Choose shelves'),
      onClick: () => setDialog('shelves'),
    },
    {
      key: 'quotes',
      icon: <ReadOutlined aria-hidden />,
      label: translate('View public posts'),
      onClick: () => setDialog('quotes'),
    },
    {
      key: 'notes',
      icon: <FileTextOutlined aria-hidden />,
      label: translate('View private notes'),
      onClick: () => setDialog('notes'),
    },
    {
      key: 'review',
      icon: <CommentOutlined aria-hidden />,
      label: translate(book.hasOpinion ? 'View review' : 'Add review'),
      onClick: () => setDialog('review'),
    },
    { type: 'divider' as const },
    {
      key: 'remove',
      icon: <DeleteOutlined aria-hidden />,
      label: translate('Remove'),
      danger: true,
      onClick: () =>
        Modal.confirm({
          title: `${translate('Remove')} ${book.title}?`,
          content: translate(
            'Your reading progress and its history will be removed. Notes may also be affected.',
          ),
          okText: translate('Remove'),
          cancelText: translate('Cancel'),
          okButtonProps: { danger: true },
          onOk: onClickRemoveActiveBook,
        }),
    },
  ].filter((item) => !!item);

  const diaryDialog =
    typeof dialog === 'object' && dialog.number === entry?.number ? dialog.kind : undefined;

  return (
    <>
      <BookCard compact book={book}>
        <Progress percent={progressPercent} />
        <div className={styles.details}>
          {total != null && (
            <span>
              {translate('Page')} {page} {translate('of')} {total}
            </span>
          )}
          {entry && today && (
            <BookDiary
              key={diaryDialog ?? 'summary'}
              entry={entry}
              today={today}
              fraction={fraction}
              refresh={refreshBooks}
              dialog={diaryDialog}
              onClose={close}
            />
          )}
        </div>
        <div className={styles.actions}>
          {total != null ? (
            <Button
              type="primary"
              className={styles.main}
              icon={<EditOutlined aria-hidden />}
              onClick={() => setDialog('page')}
            >
              {translate('Update progress')}
            </Button>
          ) : hasFile === true ? (
            <Button
              type="primary"
              className={styles.main}
              icon={<ReadOutlined aria-hidden />}
              href={`/reader/${id}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {translate('Read', 'Read (action)')}
            </Button>
          ) : hasFile === false ? (
            <Button
              type="primary"
              className={styles.main}
              loading={busy}
              disabled={busy}
              onClick={() => document.getElementById(`book-file-${id}`)?.click()}
            >
              {translate('Add book file')}
            </Button>
          ) : null}
          {total != null && fraction < 1 && <TimerButton activeBookId={id} />}
          <Dropdown menu={{ items: actionItems }} trigger={['click']}>
            <Button aria-label={translate('More book actions')} icon={<EllipsisOutlined />} />
          </Dropdown>
          {(fraction >= 1 || entry?.history.some((period) => period.finished)) && (
            <Button block onClick={() => setDialog('feedback')}>
              Мои впечатления
            </Button>
          )}
        </div>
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
        {hasFile === false && (
          <input
            id={`book-file-${id}`}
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
                await readerApi.upload(id, file);
                fileCheck.current++;
                setHasFile(true);
              } catch {
                setFileError('Upload failed. Check the file and try again.');
              } finally {
                setBusy(false);
              }
            }}
          />
        )}
      </BookCard>
      {dialog === 'feedback' && <ReadingFeedback book={book} onClose={close} />}
      {dialog === 'notes' && <PrivateNotes activeBookId={id} open onClose={close} />}
      {dialog === 'review' &&
        (book.hasOpinion ? (
          <BookOpinionView bookId={book.id} onChanged={refreshBooks} onClose={close} />
        ) : (
          <AddBookOpinion bookId={book.id} onAddBookOpinion={onAddBookOpinion} onClose={close} />
        ))}
      {dialog === 'quotes' && <BookNotes activeBookId={id} onClose={close} />}
      {dialog === 'shelves' && <ShelfModal bookId={book.id} onClose={close} />}
      {dialog === 'page' && total != null && (
        <PaperProgress
          id={id}
          total={total}
          page={page}
          timeOfUpdate={timeOfUpdate}
          refresh={refreshBooks}
          onClose={close}
        />
      )}
    </>
  );
};

export default ActiveBookForList;
