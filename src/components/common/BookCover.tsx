import React, { useState } from 'react';
import styles from './BookCover.module.css';

export default function BookCover({
  imageDataBase64,
  openLibraryCoverId,
  alt,
  className,
  style,
}: {
  imageDataBase64?: string | null;
  openLibraryCoverId?: number | null;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [failedId, setFailedId] = useState<number | null>(null);
  const [finishedSrc, setFinishedSrc] = useState<string | null>(null);
  const fallback = `data:image/png;base64,${imageDataBase64 ?? ''}`;
  const src =
    openLibraryCoverId && failedId !== openLibraryCoverId
      ? `https://covers.openlibrary.org/b/id/${openLibraryCoverId}-M.jpg?default=false`
      : fallback;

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
