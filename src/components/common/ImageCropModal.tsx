import React, { useEffect, useRef, useState } from 'react';
import { Modal, Alert } from 'antd';
import { useLanguage } from 'app/language';
import ReactCrop, { centerCrop, makeAspectCrop, type PercentCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { cropImage } from './imageCrop';
import './imageCrop.css';

export default function ImageCropModal({
  file,
  circle,
  onCancel,
  onConfirm,
}: {
  file?: File;
  circle?: boolean;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}) {
  const { language } = useLanguage();
  const ru = language === 'ru';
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
  const aspect = circle ? 1 : 16 / 9;

  return (
    <Modal
      open={!!file}
      title={
        circle
          ? ru
            ? 'Область аватара'
            : 'Choose avatar area'
          : ru
            ? 'Область обложки'
            : 'Choose cover area'
      }
      okText={ru ? 'Применить' : 'Apply'}
      cancelText={ru ? 'Отмена' : 'Cancel'}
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
          onConfirm(await cropImage(image.current, crop, circle ? 512 : 1200, circle ? 512 : 675));
        } catch {
          setError(true);
        } finally {
          setBusy(false);
        }
      }}
    >
      <p>
        {ru
          ? 'Переместите рамку и измените её размер, чтобы выбрать область изображения.'
          : 'Move and resize the frame to choose the image area.'}
      </p>
      {url && (
        <ReactCrop
          crop={crop}
          ariaLabels={
            ru
              ? {
                  cropArea: 'Область обрезки',
                  nwDragHandle: 'Левый верхний угол',
                  nDragHandle: 'Верхний край',
                  neDragHandle: 'Правый верхний угол',
                  eDragHandle: 'Правый край',
                  seDragHandle: 'Правый нижний угол',
                  sDragHandle: 'Нижний край',
                  swDragHandle: 'Левый нижний угол',
                  wDragHandle: 'Левый край',
                }
              : undefined
          }
          aspect={aspect}
          circularCrop={circle}
          keepSelection
          disabled={busy}
          onChange={(_, percent) => setCrop(percent)}
        >
          <img
            ref={image}
            src={url}
            alt={ru ? 'Изображение для обрезки' : 'Image to crop'}
            onError={() => setError(true)}
            onLoad={(event) => {
              const { naturalWidth, naturalHeight } = event.currentTarget;
              setCrop(
                centerCrop(
                  makeAspectCrop({ unit: '%', width: 90 }, aspect, naturalWidth, naturalHeight),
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
          message={
            ru
              ? 'Не удалось обработать изображение. Выберите другой файл.'
              : 'Could not process the image. Choose another file.'
          }
        />
      )}
    </Modal>
  );
}
