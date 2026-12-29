import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ROUT_PAGE_NAME } from 'common';
import BookCover from 'components/common/BookCover';
import { sharedObserver } from 'components/common/sharedObserver';
import type { ProfileBook } from 'query/users/models';

export const watchBook = sharedObserver({ rootMargin: '150px 0px' });

export default memo(function BookCoverLink({
  book,
  className,
  coverClassName,
  fallback,
}: {
  book: ProfileBook;
  className?: string;
  coverClassName?: string;
  fallback?: ReactNode;
}) {
  const link = useRef<HTMLAnchorElement>(null);
  const [ready, setReady] = useState(() => typeof IntersectionObserver === 'undefined');
  const hasCover = !!(book.personalCoverUrl || book.coverUrl || book.openLibraryCoverId);
  useEffect(() => {
    if (!hasCover || ready || !link.current) return;

    return watchBook(link.current, (entry) => {
      if (entry.isIntersecting) setReady(true);
    });
  }, [hasCover, ready]);

  return (
    <Link
      ref={link}
      to={`${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${book.id}`}
      className={className}
      title={book.title}
      aria-label={book.title}
      onFocus={() => setReady(true)}
    >
      {ready && hasCover ? (
        <BookCover
          className={coverClassName}
          personalCoverUrl={book.personalCoverUrl}
          coverUrl={book.coverUrl}
          openLibraryCoverId={book.openLibraryCoverId}
          alt={book.title}
          fallback={fallback}
        />
      ) : (
        (fallback ?? <span className={coverClassName} />)
      )}
    </Link>
  );
});
