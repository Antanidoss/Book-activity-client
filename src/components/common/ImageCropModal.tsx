import React, { useEffect, useRef, useState } from 'react';
import { Modal, Alert } from 'antd';
import ReactCrop, { centerCrop, makeAspectCrop, type PercentCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { cropImage } from './imageCrop';
import './imageCrop.css';

export default function ImageCropModal({
  file,
  circle,
  free,
  onCancel,
  onConfirm,
}: {
  file?: File;
  circle?: boolean;
  free?: boolean;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}) {
  const [url, setUrl] = useState('');
  const [crop, setCrop] = useState<PercentCrop>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    setCrop(undefined);
    setError(false);
    if (!file) {
      setUrl('');

      return;
    }

    const next = URL.createObjectURL(file);
    setUrl(next);

    return () => URL.revokeObjectURL(next);
  }, [file]);
  const aspect = free ? undefined : circle ? 1 : 16 / 9;

  return (
    <Modal
      open={!!file}
      title={free ? 'Область изображения' : circle ? 'Область аватара' : 'Область обложки'}
      okText={'Применить'}
      cancelText={'Отмена'}
      onCancel={() => {
        if (!busy) onCancel();
      }}
      cancelButtonProps={{ disabled: busy }}
      confirmLoading={busy}
      okButtonProps={{ disabled: !crop || busy }}
      maskClosable={!busy}
      closable={!busy}
      keyboard={!busy}
      onOk={async () => {
        if (!image.current || !crop || busy) return;
        setBusy(true);
        try {
          if (free && crop.x === 0 && crop.y === 0 && crop.width === 100 && crop.height === 100) {
            onConfirm(file!);
          } else if (free) {
            const width = (image.current.naturalWidth * crop.width) / 100;
            const height = (image.current.naturalHeight * crop.height) / 100;
            const scale = Math.min(1, 4096 / Math.max(width, height));
            onConfirm(
              await cropImage(
                image.current,
                crop,
                Math.max(1, Math.round(width * scale)),
                Math.max(1, Math.round(height * scale)),
                file?.type === 'image/jpeg' ? 'image/jpeg' : 'image/png',
                true,
              ),
            );
          } else {
            onConfirm(
              await cropImage(image.current, crop, circle ? 512 : 1200, circle ? 512 : 675),
            );
          }
        } catch {
          setError(true);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>
        {free
          ? 'Выберите область рамкой или оставьте изображение целиком. Отмена пропустит это изображение.'
          : 'Переместите рамку и измените её размер, чтобы выбрать область изображения.'}
      </p>
      {url && (
        <ReactCrop
          crop={crop}
          ariaLabels={{
            cropArea: 'Область обрезки',
            nwDragHandle: 'Левый верхний угол',
            nDragHandle: 'Верхний край',
            neDragHandle: 'Правый верхний угол',
            eDragHandle: 'Правый край',
            seDragHandle: 'Правый нижний угол',
            sDragHandle: 'Нижний край',
            swDragHandle: 'Левый нижний угол',
            wDragHandle: 'Левый край',
          }}
          aspect={aspect}
          circularCrop={circle}
          keepSelection
          disabled={busy}
          onChange={(_, percent) => setCrop(percent)}
        >
          <img
            ref={image}
            src={url}
            alt={'Изображение для обрезки'}
            onError={() => setError(true)}
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              setCrop(
                free
                  ? { unit: '%', x: 0, y: 0, width: 100, height: 100 }
                  : centerCrop(
                      makeAspectCrop(
                        { unit: '%', width: 90 },
                        aspect!,
                        naturalWidth,
                        naturalHeight,
                      ),
                      naturalWidth,
                      naturalHeight,
                    ),
              );
            }}
          />
        </ReactCrop>
      )}
      {error && (
        <Alert
          type="error"
          role="alert"
          message={'Не удалось обработать изображение. Выберите другой файл.'}
        />
      )}
    </Modal>
  );
}
