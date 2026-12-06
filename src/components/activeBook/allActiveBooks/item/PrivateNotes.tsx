import React, { useEffect, useState } from 'react';
import { Button, Empty, Modal, Spin, Typography } from 'antd';
import { translate, useLanguage } from 'app/language';
import { readerApi, type ReaderNote } from 'components/reader/api';
import { quoteStyle } from 'components/common/quoteStyle';

export default function PrivateNotes({
  activeBookId,
  open,
  onClose,
}: {
  activeBookId: string;
  open: boolean;
  onClose: () => void;
}) {
  useLanguage();
  const [notes, setNotes] = useState<ReaderNote[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    setError(false);
    readerApi
      .notes(activeBookId)
      .then((result) => {
        if (active) setNotes(result);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeBookId, open, attempt]);

  return (
    <Modal
      title={translate('Private notes')}
      open={open}
      onCancel={onClose}
      footer={null}
      destroyOnHidden
    >
      {loading ? (
        <Spin />
      ) : error ? (
        <div role="alert">
          {translate('Could not load notes.')}{' '}
          <Button onClick={() => setAttempt((value) => value + 1)}>{translate('Try again')}</Button>
        </div>
      ) : notes.length ? (
        notes.map((note) => (
          <Typography.Paragraph
            key={note.id}
            style={{ ...quoteStyle, marginTop: 16, whiteSpace: 'pre-wrap' }}
          >
            {note.text}
          </Typography.Paragraph>
        ))
      ) : (
        <Empty description={translate('No private notes yet')} />
      )}
    </Modal>
  );
}
