import { useRef, useState } from 'react';
import { PictureOutlined, UploadOutlined } from '@ant-design/icons';
import { Alert, Button, Modal, Space } from 'antd';
import { instanceAxios } from 'api/instanceAxios';
import { translate } from 'app/language';
import type { ProfileBook } from 'query/users/models';

type Props = { book: ProfileBook; refresh: () => void };

export function PersonalCoverButton({ book, refresh }: Props) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        icon={<PictureOutlined aria-hidden />}
        aria-label="Изменить обложку"
        title="Изменить обложку"
        onClick={() => setOpen(true)}
      />
      {open && <PersonalCover book={book} refresh={refresh} onClose={() => setOpen(false)} />}
    </>
  );
}

export default function PersonalCover({ book, refresh, onClose }: Props & { onClose: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const path = `/api/personal-covers/${book.id}`;

  async function save(file?: File) {
    if (busy) return;
    if (file && !['image/png', 'image/jpeg'].includes(file.type)) {
      setError(translate('Unsupported format. Choose a PNG or JPG image.'));

      return;
    }

    if (file && (!file.size || file.size > 5 * 1024 * 1024)) {
      setError(translate('Choose a non-empty file of up to 5 MB.'));

      return;
    }

    setBusy(true);
    setError('');
    try {
      if (file) {
        const data = new FormData();
        data.append('image', file);
        await instanceAxios.put(path, data);
      } else {
        await instanceAxios.delete(path);
      }

      onClose();
      refresh();
    } catch {
      setError('Обложка не изменилась. Попробуйте ещё раз.');
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title="Изменить обложку"
      onCancel={onClose}
      footer={null}
      closable={!busy}
      maskClosable={!busy}
      keyboard={!busy}
    >
      <p>Новую обложку книги «{book.title}» увидите только вы. Выберите JPG или PNG до 5 МБ.</p>
      <Space wrap>
        <Button
          type="primary"
          icon={<UploadOutlined />}
          loading={busy}
          onClick={() => input.current?.click()}
        >
          Выбрать обложку
        </Button>
        <input
          ref={input}
          hidden
          type="file"
          aria-label="Выбрать обложку"
          accept="image/jpeg,image/png"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void save(file);
          }}
        />
        {book.personalCoverUrl && (
          <Button disabled={busy} onClick={() => void save()}>
            Вернуть обложку из каталога
          </Button>
        )}
      </Space>
      {error && <Alert type="error" role="alert" message={error} />}
    </Modal>
  );
}
