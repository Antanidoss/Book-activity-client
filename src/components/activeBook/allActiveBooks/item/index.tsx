import ReadingFeedback from 'components/dna/ReadingFeedback';
import BookDiary, { type DiaryDialog } from 'components/diary/BookDiary';
import type { DiaryEntry } from 'components/diary/api';
import { TimerButton } from 'components/readingTimer';
import { ShelfModal } from 'components/shelves';
import { translate } from 'app/language';
import { Button, Dropdown, Modal, Progress, message } from 'antd';
import { isAxiosError } from 'axios';
import React, { useCallback, useEffect, useState } from 'react';
import { useLinkClickHandler, useNavigate } from 'react-router-dom';
import {
  CalendarOutlined,
  CheckCircleOutlined,
  CommentOutlined,
  EditOutlined,
  FolderOpenOutlined,
  HistoryOutlined,
  ReadOutlined,
  PictureOutlined,
  RedoOutlined,
  DeleteOutlined,
  EllipsisOutlined,
  FileTextOutlined,
} from '@ant-design/icons';
import { GetActiveBooksItem } from 'query';
import { activeBookApi, apiErrorKey, isBadStatusCode } from 'api';
import AddBookOpinion from '../../../bookOpinion/addBookOpinion';
import BookOpinionView from '../../../bookOpinion/bookOpinionView';
import BookNotes from './BookNotes';
import PrivateNotes from './PrivateNotes';
import PaperProgress from './PaperProgress';
import BookCard from '../BookCard';
import PersonalCover from '../PersonalCover';
import styles from './index.module.css';
import { readerApi } from 'components/reader/api';
import { bookFileAccept, isBookFile } from 'components/reader/bookFile';

const ActiveBookForList: React.FC<{
  activeBook: GetActiveBooksItem;
  entry?: DiaryEntry;
  today?: string;
  refreshBooks: () => void;
  refreshReading?: () => void;
}> = ({ activeBook, refreshBooks, refreshReading = refreshBooks, entry, today }) => {
  const [activeBookState, setActiveBook] = useState(activeBook);
  const [completing, setCompleting] = useState(false);
  const [dialog, setDialog] = useState<
    | { kind: DiaryDialog; number: number }
    | { kind: 'complete'; expectedUpdate: string }
    | 'notes'
    | 'quotes'
    | 'cover'
    | 'shelves'
    | 'page'
    | 'review'
    | 'feedback'
  >();
  const close = () => setDialog(undefined);

  useEffect(() => {
    setActiveBook(activeBook);
  }, [activeBook]);

  const onClickRemoveActiveBook = useCallback(() => {
    return activeBookApi.removeActiveBook(activeBookState.id).then((res) => {
      if (isBadStatusCode(res.status)) {
        message.error(translate('The active book could not be deleted, please try again'), 6);
      } else {
        refreshReading();
        message.success(translate('Active book has been successfully deleted'), 6);
      }
    });
  }, [activeBookState.id, refreshReading]);

  const onAddBookOpinion = () => {
    setActiveBook((current) => ({
      ...current,
      book: { ...current.book, hasOpinion: true },
    }));
    refreshBooks();
  };

  const fraction = activeBookState.readingFraction ?? 0;
  const progressPercent = fraction >= 1 ? 100 : Math.min(99, Math.round(fraction * 100));

  const { id, book, hasFile, paperPageCount: total, timeOfUpdate } = activeBookState;
  const readerPath = `/reader/${id}`;
  const openReader = useLinkClickHandler(readerPath);
  const page = total == null ? 0 : Math.round(fraction * total);

  async function completeReading(expectedUpdate: string) {
    setCompleting(true);
    try {
      await readerApi.completeReading(id, expectedUpdate);
      if (total != null) window.dispatchEvent(new Event('paper-progress-changed'));
      message.success(translate('Book marked as read.'));
      close();
      refreshReading();
    } catch (error) {
      if (
        isAxiosError(error) &&
        (error.response?.status === 409 || error.response?.status === 404)
      ) {
        close();
        refreshReading();
      }
    } finally {
      setCompleting(false);
    }
  }

  const actionItems = [
    fraction < 1 && {
      key: 'complete',
      icon: <CheckCircleOutlined aria-hidden />,
      label: translate('Mark as read'),
      onClick: () => setDialog({ kind: 'complete', expectedUpdate: timeOfUpdate }),
    },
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
      key: 'cover',
      icon: <PictureOutlined aria-hidden />,
      label: 'Изменить обложку',
      onClick: () => setDialog('cover'),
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
    typeof dialog === 'object' && 'number' in dialog && dialog.number === entry?.number
      ? dialog.kind
      : undefined;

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
              refresh={refreshReading}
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
          ) : hasFile ? (
            <Button
              type="primary"
              className={styles.main}
              icon={<ReadOutlined aria-hidden />}
              href={readerPath}
              onClick={openReader}
            >
              {translate('Read', 'Read (action)')}
            </Button>
          ) : (
            <AttachBookFile
              id={id}
              publicBookId={book.publicEditionId ? book.id : undefined}
              onAttached={() => {
                setActiveBook((current) => ({ ...current, hasFile: true }));
                refreshReading();
              }}
            />
          )}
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
      </BookCard>
      {typeof dialog === 'object' && dialog.kind === 'complete' && (
        <Modal
          open
          title={`${book.title} — ${translate('Mark as read?')}`}
          okText={translate('Mark as read')}
          cancelText={translate('Cancel')}
          confirmLoading={completing}
          cancelButtonProps={{ disabled: completing }}
          onCancel={() => !completing && close()}
          onOk={() => completeReading(dialog.expectedUpdate)}
        >
          {translate(
            "Progress will reach 100%. The remaining progress will count towards today's statistics.",
          )}
        </Modal>
      )}
      {dialog === 'cover' && <PersonalCover book={book} refresh={refreshBooks} onClose={close} />}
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
          refresh={refreshReading}
          onClose={close}
        />
      )}
    </>
  );
};

function AttachBookFile({
  id,
  publicBookId,
  onAttached,
}: {
  id: string;
  publicBookId?: string;
  onAttached: () => void;
}) {
  const navigate = useNavigate();
  const [fileError, setFileError] = useState('');
  const [busy, setBusy] = useState<'public' | 'upload'>();

  return (
    <>
      {publicBookId && (
        <Button
          type="primary"
          className={styles.main}
          loading={busy === 'public'}
          disabled={!!busy}
          onClick={async () => {
            setBusy('public');
            setFileError('');
            try {
              const { activeBookId } = await readerApi.publicEdition(publicBookId);
              onAttached();
              navigate(`/reader/${activeBookId}`);
            } catch (error) {
              setFileError(apiErrorKey(isAxiosError(error) ? error.response?.data : undefined));
            } finally {
              setBusy(undefined);
            }
          }}
        >
          {translate('Read now')}
        </Button>
      )}
      <Button
        type={publicBookId ? 'default' : 'primary'}
        className={styles.main}
        loading={busy === 'upload'}
        disabled={!!busy}
        onClick={() => document.getElementById(`book-file-${id}`)?.click()}
      >
        {translate('Add book file')}
      </Button>
      <input
        id={`book-file-${id}`}
        aria-label={translate('Add book file')}
        type="file"
        accept={bookFileAccept}
        hidden
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          if (!isBookFile(file)) {
            setFileError('Choose a PDF, EPUB or FB2 file up to 50 MB.');

            return;
          }

          setBusy('upload');
          setFileError('');
          try {
            await readerApi.upload(id, file);
            onAttached();
          } catch {
            setFileError('Upload failed. Check the file and try again.');
          } finally {
            setBusy(undefined);
          }
        }}
      />
      {fileError && <div role="alert">{translate(fileError)}</div>}
    </>
  );
}

export default React.memo(ActiveBookForList);
