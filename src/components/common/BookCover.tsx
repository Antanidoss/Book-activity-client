import React, { useState } from 'react';
import { BookOutlined } from '@ant-design/icons';
import { SERVER_ADDRESS } from 'api/instanceAxios';
import placeholder from './catalog-placeholder.png';
import styles from './BookCover.module.css';

const googleMarker = /&googleBooks=(\d{13}|\d{9}[\dX])$/;
const recentThumbnails: string[] = [];

export function GoogleBooksCredit({ coverUrl }: { coverUrl?: string | null }) {
  const isbn = coverUrl?.match(googleMarker)?.[1];

  if (!isbn) return null;

  return (
    <a
      href={`https://books.google.com/books?vid=ISBN${isbn}`}
      target="_blank"
      rel="noopener noreferrer"
      className={styles.credit}
      aria-label="Google Books"
    >
      <img
        src="https://books.google.com/googlebooks/images/poweredby.png"
        alt="Powered by Google"
        width={62}
        height={30}
        loading="lazy"
        referrerPolicy="no-referrer"
      />
    </a>
  );
}

export default function BookCover({
  coverUrl,
  coverPreview,
  fullSize = false,
  personalCoverUrl,
  openLibraryCoverId,
  alt,
  className,
  style,
  fallback,
}: {
  coverUrl?: string | null;
  coverPreview?: string | null;
  fullSize?: boolean;
  personalCoverUrl?: string | null;
  openLibraryCoverId?: number | null;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  fallback?: React.ReactNode;
}) {
  const [failedPersonal, setFailedPersonal] = useState<string | null>(null);
  const [failedRemote, setFailedRemote] = useState<string | null>(null);
  const [failedThumbnail, setFailedThumbnail] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [finishedSrc, setFinishedSrc] = useState<string | null>(null);
  const isbn = coverUrl?.match(googleMarker)?.[1];
  const base = SERVER_ADDRESS?.replace(/\/$/, '') ?? '';
  const personal = personalCoverUrl ? base + personalCoverUrl : null;
  const stored = coverUrl?.replace(googleMarker, '');
  const match = stored?.match(/^(\/api\/books\/[\w-]+\/cover)\?v=(\d+)$/);
  const cdn = import.meta.env.VITE_COVER_CDN_URL?.replace(/\/$/, '') || base;
  const thumbnail = match ? `${cdn}${match[1]}-300-${match[2]}.webp` : null;
  const original = stored ? base + stored : null;
  const storedImage =
    !fullSize && coverPreview === ''
      ? placeholder
      : !fullSize && thumbnail && thumbnail !== failedThumbnail
        ? thumbnail
        : original;
  const remote = openLibraryCoverId
    ? `https://covers.openlibrary.org/b/id/${openLibraryCoverId}-M.jpg?default=false`
    : isbn
      ? `https://books.google.com/books/content?vid=ISBN${isbn}&printsec=frontcover&img=1&zoom=1&source=gbs_api`
      : null;
  const catalog = remote && remote !== failedRemote ? remote : storedImage;
  const src = personal && personal !== failedPersonal ? personal : catalog;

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

  const loading = finishedSrc !== src;
  let preview: string | undefined;
  if (loading && src === storedImage) {
    if (fullSize && thumbnail && recentThumbnails.includes(thumbnail)) preview = thumbnail;
    else if (coverPreview && /^[A-Za-z0-9+/]+={0,2}$/.test(coverPreview))
      preview = `data:image/webp;base64,${coverPreview}`;
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      title={isbn && src === remote ? 'Google Books' : undefined}
      className={`${className ?? ''} ${preview ? styles.preview : loading ? styles.loading : ''}`}
      style={preview ? { ...style, backgroundImage: `url("${preview}")` } : style}
      aria-busy={loading}
      onLoad={() => {
        if (src === thumbnail) {
          recentThumbnails.push(src);
          if (recentThumbnails.length > 100) recentThumbnails.shift();
        }

        setFinishedSrc(src);
      }}
      onError={() => {
        if (src === personal) setFailedPersonal(src);
        else if (src === remote) setFailedRemote(src);
        else if (src === thumbnail) setFailedThumbnail(src);
        else setFailedSrc(src);
      }}
    />
  );
}
