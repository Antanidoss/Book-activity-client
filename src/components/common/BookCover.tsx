import React, { useState } from 'react';
import { BookOutlined } from '@ant-design/icons';
import { SERVER_ADDRESS } from 'api/instanceAxios';
import styles from './BookCover.module.css';

export default function BookCover({
  coverUrl,
  openLibraryCoverId,
  alt,
  className,
  style,
  fallback,
}: {
  coverUrl?: string | null;
  openLibraryCoverId?: number | null;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  fallback?: React.ReactNode;
}) {
  const [failedId, setFailedId] = useState<number | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [finishedSrc, setFinishedSrc] = useState<string | null>(null);
  const storedImage = coverUrl ? `${SERVER_ADDRESS?.replace(/\/$/, '') ?? ''}${coverUrl}` : null;
  const src =
    openLibraryCoverId && failedId !== openLibraryCoverId
      ? `https://covers.openlibrary.org/b/id/${openLibraryCoverId}-M.jpg?default=false`
      : storedImage;

  if (!src || src === failedSrc)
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
        else setFailedSrc(src);
      }}
    />
  );
}
