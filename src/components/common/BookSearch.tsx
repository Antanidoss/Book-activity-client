import { ArrowRightOutlined, RightOutlined } from '@ant-design/icons';
import { useQuery, type DocumentNode } from '@apollo/client';
import { Input } from 'antd';
import { translate } from 'app/language';
import { ROUT_PAGE_NAME } from 'common';
import type { GetBooksItem } from 'query';
import type { ProfileBook } from 'query/users/models';
import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import BookCover from './BookCover';
import styles from './BookSearch.module.css';

type Book = ProfileBook & Pick<GetBooksItem, 'bookAuthors'> & { isWanted?: boolean };
type Reading = { id: string | null; readingFraction: number; book: Book };
type Suggestions = { books: { totalCount: number; items: (Book | Reading)[] } };
type Props = {
  label: string;
  placeholder: string;
  value?: string | null;
  query: DocumentNode;
  variables: (term: string) => Record<string, unknown>;
  onSearch: (title?: string) => void;
};

function highlight(text: string, term: string) {
  const index = text.toLowerCase().indexOf(term.toLowerCase());
  if (index < 0) return text;

  return (
    <>
      {text.slice(0, index)}
      <mark>{text.slice(index, index + term.length)}</mark>
      {text.slice(index + term.length)}
    </>
  );
}

function progress(item: Reading) {
  if (!item.id) return item.book.isWanted ? translate('Want to read') : null;
  if (item.readingFraction >= 1) return translate('Finished');

  return Math.min(99, Math.round(item.readingFraction * 100)) + '%';
}

function Matches({
  query,
  variables,
  term,
  submit,
}: Pick<Props, 'query' | 'variables'> & { term: string; submit: () => void }) {
  const { data, loading, error } = useQuery<Suggestions>(query, {
    variables: { ...variables(term), take: 4 },
    fetchPolicy: 'no-cache',
    context: { silent: true },
  });

  if (loading) return <div className={styles.message}>{translate('Searching for books')}</div>;
  if (error || !data)
    return <div className={styles.message}>{translate('Could not load books. Try again.')}</div>;
  if (!data.books.items.length)
    return <div className={styles.message}>{translate('No books match your filters')}</div>;

  return (
    <>
      {data.books.items.map((item) => {
        const book = 'book' in item ? item.book : item;
        const authors = book.bookAuthors
          .map(({ author }) => `${author.firstName} ${author.surname}`.trim())
          .join(', ');

        return (
          <Link
            key={item.id ?? book.id}
            className={styles.row}
            to={`${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${book.id}`}
          >
            <BookCover
              className={styles.cover}
              alt=""
              coverUrl={book.coverUrl}
              personalCoverUrl={book.personalCoverUrl}
              openLibraryCoverId={book.openLibraryCoverId}
            />
            <span className={styles.text}>
              <strong>{highlight(book.title, term)}</strong>
              <span>{highlight(authors, term)}</span>
            </span>
            {'book' in item && progress(item)}
            <RightOutlined aria-hidden />
          </Link>
        );
      })}
      <button type="button" className={styles.all} onClick={submit}>
        {translate('Show all')} ({data.books.totalCount}) <ArrowRightOutlined aria-hidden />
      </button>
    </>
  );
}

export default function BookSearch({
  label,
  placeholder,
  value,
  query,
  variables,
  onSearch,
}: Props) {
  const [draft, setDraft] = useState(value ?? '');
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const term = draft.trim();
  const id = useId();

  useEffect(() => {
    setDraft(value ?? '');
    setOpen(false);
    setReady(false);
  }, [value]);

  useEffect(() => {
    if (!open || !term) return;
    const timer = setTimeout(() => setReady(true), 300);

    return () => clearTimeout(timer);
  }, [term, open]);

  const close = () => {
    setOpen(false);
    setReady(false);
  };

  const submit = () => {
    close();
    setDraft(term);
    onSearch(term || undefined);
  };

  return (
    <div
      className={styles.search}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
      onKeyDown={(event) => {
        if (!open || !term) return;
        const input = event.currentTarget.querySelector('input')!;
        if (event.key === 'Escape') {
          event.preventDefault();
          input.focus();
          close();
        }

        if (!ready || !['ArrowDown', 'ArrowUp'].includes(event.key)) return;
        const choices = [
          input,
          ...event.currentTarget.querySelectorAll<HTMLElement>(
            '[data-matches] a, [data-matches] button',
          ),
        ];
        const index = choices.indexOf(event.target as HTMLElement);
        if (index < 0 || choices.length === 1) return;
        event.preventDefault();
        choices[
          (index + (event.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length
        ].focus();
      }}
    >
      <Input.Search
        size="large"
        aria-label={label}
        aria-controls={ready ? id : undefined}
        placeholder={placeholder}
        autoComplete="off"
        value={draft}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          if (next.trim() !== term) setReady(false);
          setOpen(!!next.trim());
          if (!next && value) onSearch();
        }}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onSearch={(_, __, info) => {
          if (info?.source !== 'clear') submit();
        }}
        allowClear
        enterButton={translate('Find')}
      />
      {ready && open && term && (
        <div
          id={id}
          data-matches
          className={styles.matches}
          aria-live="polite"
          onMouseDown={(e) => e.preventDefault()}
        >
          <Matches query={query} variables={variables} term={term} submit={submit} />
        </div>
      )}
    </div>
  );
}
