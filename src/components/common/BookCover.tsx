import React, { useState } from 'react';
import { BookOutlined } from '@ant-design/icons';
import styles from './BookCover.module.css';

export default function BookCover({
  imageDataBase64,
  openLibraryCoverId,
  alt,
  className,
  style,
  fallback,
}: {
  imageDataBase64?: string | null;
  openLibraryCoverId?: number | null;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  fallback?: React.ReactNode;
}) {
  const [failedId, setFailedId] = useState<number | null>(null);
  const [finishedSrc, setFinishedSrc] = useState<string | null>(null);
  const storedImage = imageDataBase64 ? `data:image/png;base64,${imageDataBase64}` : null;
  const src =
    openLibraryCoverId && failedId !== openLibraryCoverId
      ? `https://covers.openlibrary.org/b/id/${openLibraryCoverId}-M.jpg?default=false`
      : storedImage;

  if (!src)
    return (
      <>
        {fallback ?? (
          <BookOutlined
            aria-label={alt}
            className={`${styles.placeholder} ${className ?? ''}`}
            style={style}
          />
        )}
      </>
    );

  return (
    <img
      src={src}
      alt={alt}
      className={`${className ?? ''} ${finishedSrc !== src ? styles.loading : ''}`}
      style={style}
      aria-busy={finishedSrc !== src}
      onLoad={() => setFinishedSrc(src)}
      onError={() => {
        if (openLibraryCoverId && failedId !== openLibraryCoverId) setFailedId(openLibraryCoverId);
        else setFinishedSrc(src);
      }}
    />
  );
}
