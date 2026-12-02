import { translate, useLanguage } from 'app/language';
import { Button, Card, Col, Dropdown, Modal, Progress, Space, Typography, message } from 'antd';
import React, { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CommentOutlined,
  DeleteOutlined,
  EditOutlined,
  EllipsisOutlined,
  PushpinOutlined,
} from '@ant-design/icons';
import { GetActiveBooksItem } from 'query';
import { activeBookApi, isBadStatusCode } from 'api';
import UpdateActiveBook from './updateActiveBook';
import AddBookOpinion from '../../../bookOpinion/addBookOpinion';
import BookOpinionView from '../../../bookOpinion/bookOpinionView';
import AddBookNote from './addBookNote';
import BookNotes from './BookNotes';
import { ROUT_PAGE_NAME } from 'common';
import styles from './index.module.css';

const { Text, Title } = Typography;

const ActiveBookForList: React.FC<{
  activeBook: GetActiveBooksItem;
  onRemoveActiveBook: (activeBookId: string) => void;
  onUpdateActiveBook: () => void;
}> = ({ activeBook, onRemoveActiveBook, onUpdateActiveBook }) => {
  useLanguage();
  const [activeBookState, setActiveBook] = useState(activeBook);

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

  const onUpdateNumberPagesRead = useCallback(
    (numberPagesRead: number) => {
      setActiveBook({ ...activeBookState, numberPagesRead });
      onUpdateActiveBook();
    },
    [activeBookState, onUpdateActiveBook],
  );

  const progressPercent = Math.round(
    (activeBookState.numberPagesRead / activeBookState.totalNumberPages) * 100,
  );

  const actionItems = [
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
        <span>
          <DeleteOutlined />{translate("Remove")}
        </span>
      ),
    },
    activeBookState.book.hasOpinion
      ? {
          key: '3',
          label: (
            <BookOpinionView
              trigger={
                <>
                  <CommentOutlined />{translate("View review")}
                </>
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
                <>
                  <CommentOutlined />{translate("Add review")}
                </>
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
            <>
              <PushpinOutlined />{translate("Publish quote")}
            </>
          }
          activeBookId={activeBookState.id}
        />
      ),
    },
  ];

  return (
    <Col xs={24} sm={12} xl={8}>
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

          <UpdateActiveBook
            trigger={
              <Button type="primary" icon={<EditOutlined />}>{translate("Update progress")}
              </Button>
            }
            activeBook={activeBookState}
            onUpdate={onUpdateNumberPagesRead}
          />
          <Link to={`/reader/${activeBookState.id}`} target="_blank" rel="noopener noreferrer"><Button>{translate("Open reader")}</Button></Link>
          <BookNotes activeBookId={activeBookState.id} />
          <Text type="secondary">
            {activeBookState.numberPagesRead} {translate('of')} {activeBookState.totalNumberPages}{' '}{translate("pages read")}
          </Text>
        </Space>
      </Card>
    </Col>
  );
};

export default ActiveBookForList;
