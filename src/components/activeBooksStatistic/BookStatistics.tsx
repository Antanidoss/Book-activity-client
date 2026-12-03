import React, { useEffect, useState } from 'react';
import { gql, useQuery } from '@apollo/client';
import { Button, Collapse } from 'antd';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { translate } from 'app/language';
import Quotes from 'components/common/Quotes';
import { readerApi } from 'components/reader/api';
import { GET_BOOK_OPINION_BY_USER_ID } from 'query';

const COUNTS = gql`query BookCounts($bookId: UUID!, $userId: UUID!, $activeBookId: UUID!, $own: Boolean!) {
  quotes(bookId: $bookId, userId: $userId, take: 1) { totalCount }
  bookNotes(userId: $userId, where: { activeBookId: { eq: $activeBookId }, isQuote: { eq: false } }, take: 1) @include(if: $own) { totalCount }
}`;

type Book = { bookId: string; activeBookId: string; readingPercentage: number; dailyProgress: Array<{ date: string; progress: number }> };
export default function BookStatistics({ book, userId, isOwner }: { book: Book; userId: string; isOwner: boolean }) {
  const [showQuotes, setShowQuotes] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [readerNoteCount, setReaderNoteCount] = useState<number>();
  const [notesError, setNotesError] = useState(false);
  const { data, loading, error } = useQuery<{ quotes: { totalCount: number }; bookNotes?: { totalCount: number } }>(COUNTS, { variables: { bookId: book.bookId, userId, activeBookId: book.activeBookId, own: isOwner }, fetchPolicy: 'network-only' });
  const review = useQuery<{ bookOpinions: { items: Array<{ grade: number; description: string }> } }>(GET_BOOK_OPINION_BY_USER_ID, { variables: { bookId: book.bookId, userId }, fetchPolicy: 'network-only' });
  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    setReaderNoteCount(undefined); setNotesError(false);
    readerApi.notes(book.activeBookId).then(notes => { if (active) setReaderNoteCount(notes.length); }).catch(() => { if (active) setNotesError(true); });
    return () => { active = false; };
  }, [book.activeBookId, isOwner]);
  const opinion = review.data?.bookOpinions.items[0];
  const daily = (book.dailyProgress ?? []).map(item => ({ ...item, progress: Math.round(item.progress * 10) / 10 }));
  return <div>
    <p>{translate('Read:')} {book.readingPercentage.toFixed(1)}% {book.readingPercentage >= 100 && `— ${translate('Completed')}`}</p>
    {loading ? <p>{translate('Loading...')}</p> : error ? <p>{translate('Could not load book statistics.')}</p> : <p>{translate('Quotes:')} {data?.quotes.totalCount ?? 0} <Button type="link" onClick={() => setShowQuotes(!showQuotes)}>{translate(showQuotes ? 'Hide quotes' : 'View quotes')}</Button></p>}
    {showQuotes && <Quotes bookId={book.bookId} userId={userId} />}
    {isOwner && <p>{translate('Notes:')} {notesError || error ? translate('Could not load notes.') : readerNoteCount === undefined || loading ? translate('Loading...') : (data?.bookNotes?.totalCount ?? 0) + readerNoteCount}</p>}
    {review.loading ? <p>{translate('Loading...')}</p> : review.error ? <p>{translate('Could not load review.')}</p> : <p>{translate('Review:')} {translate(opinion ? 'Written' : 'Not written')} {opinion && <Button type="link" onClick={() => setShowReview(!showReview)}>{translate(showReview ? 'Hide review' : 'View review')}</Button>}</p>}
    {showReview && opinion && <p>{opinion.grade}/5 — {opinion.description}</p>}
    <h4>{translate('Reading by day')}</h4>
    {daily.length ? <><div style={{ width: '100%', height: 240 }} aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><BarChart data={daily}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" /><YAxis /><Tooltip /><Bar dataKey="progress" fill="#4096ff" name={translate('Progress')} /></BarChart></ResponsiveContainer></div><Collapse items={[{ key: 'days', label: translate('Show chart data'), children: <table><tbody>{daily.map(item => <tr key={item.date}><th scope="row">{item.date}</th><td>{item.progress.toFixed(1)}</td></tr>)}</tbody></table> }]} /></> : <p>{translate('No recorded progress for this book.')}</p>}
  </div>;
}
