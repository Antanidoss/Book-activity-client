import React, { useEffect, useState } from 'react';
import { Button, Card, Typography } from 'antd';
import {
  BookOutlined,
  CloseOutlined,
  HistoryOutlined,
  LockOutlined,
  ShareAltOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { instanceAxios } from 'api/instanceAxios';
import BookCover from 'components/common/BookCover';
import { quoteStyle } from 'components/common/quoteStyle';
import { readSetting, writeSetting } from 'components/reader/readerSettings';
import Composer, { type MentionedBook } from './Composer';
import styles from './ReadingMemory.module.css';

type Memory = {
  userId: string;
  day: string;
  noteDate: string;
  isAnniversary: boolean;
  isQuote: boolean;
  text: string;
  book: MentionedBook;
  authors: string[];
};

export default function ReadingMemory({
  userId,
  onCreated,
}: {
  userId: string;
  onCreated: () => void;
}) {
  const storageKey = `reading-memory:hidden:${userId}`;
  const [memory, setMemory] = useState<Memory>();
  const [hidden, setHidden] = useState(false);
  const [draft, setDraft] = useState<Memory>();

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const load = async () => {
      const tomorrow = new Date();
      tomorrow.setUTCHours(24, 0, 0, 0);
      try {
        const { data } = await instanceAxios.get<Memory | null>('/api/feed/memory');
        if (!active) return;
        const visible = data?.userId === userId && readSetting(storageKey) !== data.day;
        setMemory(visible && Date.now() < tomorrow.getTime() ? data : undefined);
        setHidden(false);
      } catch {
        // The API reports errors independently of loading the rest of the feed.
        if (active) setMemory(undefined);
      }

      if (!active) return;
      timer = setTimeout(load, tomorrow.getTime() - Date.now());
    };

    void load();

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [storageKey, userId]);

  const toggle = () => {
    if (!memory) return;
    writeSetting(storageKey, hidden ? '' : memory.day);
    setHidden(!hidden);
  };

  return (
    <>
      {memory &&
        (hidden ? (
          <div className={styles.undo} role="status">
            Воспоминание скрыто до завтра
            <Button type="link" onClick={toggle}>
              Вернуть
            </Button>
          </div>
        ) : (
          <Card className={styles.card}>
            <div className={styles.heading}>
              <HistoryOutlined />
              {memory.isAnniversary ? 'В этот день год назад' : 'Книжное воспоминание'}
              <Button
                type="text"
                aria-label="Скрыть до завтра"
                title="Скрыть до завтра"
                icon={<CloseOutlined />}
                onClick={toggle}
              />
            </div>
            <div className={styles.content}>
              <BookCover
                className={styles.cover}
                alt={memory.book.title}
                imageDataBase64={memory.book.imageDataBase64}
                openLibraryCoverId={memory.book.openLibraryCoverId}
              />
              <div>
                <h3>{memory.book.title}</h3>
                <Typography.Text type="secondary">{memory.authors.join(', ')}</Typography.Text>
              </div>
              <blockquote style={{ ...quoteStyle, padding: '12px 16px' }}>
                <small>
                  {memory.isQuote ? 'Ваша опубликованная цитата' : 'Ваша заметка'} ·{' '}
                  <time dateTime={memory.noteDate}>
                    {new Date(memory.noteDate).toLocaleDateString('ru-RU', {
                      dateStyle: 'long',
                      timeZone: 'UTC',
                    })}
                  </time>
                </small>
                <div className={styles.text} tabIndex={0}>
                  {memory.text}
                </div>
              </blockquote>
            </div>
            <div className={styles.actions}>
              <Link className={styles.open} to={`/book?bookId=${memory.book.id}`}>
                <BookOutlined aria-hidden="true" />
                Открыть книгу
              </Link>
              <Button icon={<ShareAltOutlined />} onClick={() => setDraft(memory)}>
                Поделиться
              </Button>
              {!memory.isQuote && (
                <span>
                  <LockOutlined /> Видно только вам
                </span>
              )}
            </div>
          </Card>
        ))}
      {draft && (
        <Composer memory={draft} onClose={() => setDraft(undefined)} onCreated={onCreated} />
      )}
    </>
  );
}
