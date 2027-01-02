import { TelegramShare } from '../../common/TelegramShare';
import BookDna from 'components/dna/BookDna';
import BookCover, { GoogleBooksCredit } from 'components/common/BookCover';
import { ratingUnit, translate } from 'app/language';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Card, Rate, Space, Tag, Typography } from 'antd';
import { CheckOutlined, CommentOutlined } from '@ant-design/icons';
import { instanceAxios } from 'api';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ROUT_PAGE_NAME } from 'common';
import { userSelectors } from 'store';
import { useLazyQuery, useQuery } from '@apollo/client';
import { useQuery as useLinkQuery } from '../../../hoc/useQuery';
import { GetBookInfo, GetBookInfoItem, GET_BOOK_INFO, GET_BOOK_TAGS } from 'query';
import TopicTags from '../TopicTags';
import { updateBookFilter, bookSelectors, useAppDispatch, useAppSelector } from 'store';
import { bookActionReturnTo, pendingBookAction, takeBookAction } from '../bookActionReturn';
import AddActiveBook from '../../activeBook/addActiveBook';
import BookOpinionView from '../../bookOpinion/bookOpinionView';
import AddBookOpinion from '../../bookOpinion/addBookOpinion';
import BookComments from './bookComments';
import Quotes from 'components/common/Quotes';
import { sharedObserver } from 'components/common/sharedObserver';
import { ShelfButton } from 'components/shelves';
import YandexAd from 'components/common/YandexAd';
import { CustomSpin } from 'commonComponents';
import styles from './index.module.css';

const { Paragraph, Text, Title } = Typography;
const observeSection = sharedObserver({ rootMargin: '240px 0px' });

function BookSection({
  id,
  label,
  children,
}: React.PropsWithChildren<{ id: string; label: string }>) {
  const section = useRef<HTMLDivElement>(null);
  const targeted = useLocation().hash === '#' + id;
  const [shown, setShown] = useState(() => targeted || typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    if (!targeted) return;
    section.current?.focus({ preventScroll: true });
  }, [targeted]);

  useEffect(() => {
    if (shown || !section.current) return;

    return observeSection(section.current, (entry) => {
      if (entry.isIntersecting) setShown(true);
    });
  }, [shown]);

  return (
    <Card
      className="page-card"
      id={id}
      ref={section}
      tabIndex={shown ? -1 : 0}
      role="group"
      aria-label={label}
      onFocus={shown ? undefined : () => setShown(true)}
      style={shown ? undefined : { minHeight: 140 }}
    >
      {shown && children}
    </Card>
  );
}

function descriptionWithLinks(description: string) {
  const text = description.replace(/^---[ \t]*\r?$/gm, '').replace(/^- (?=\[)/gm, '• ');

  return text.split(/(\[[^\]\n]+\]\(https?:\/\/[^\s()]+\))/gi).map((part, i) => {
    if (i % 2 === 0) return part;
    const split = part.indexOf('](');
    const href = part.slice(split + 2, -1);

    try {
      return (
        <a key={i} href={new URL(href).href}>
          {part.slice(1, split)}
        </a>
      );
    } catch {
      return part;
    }
  });
}

const BookInfo: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const attemptedBookmark = useRef<string>();
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const user = useAppSelector(userSelectors.curUser);
  const dispatch = useAppDispatch();
  const query = useLinkQuery();

  const bookFilter = useAppSelector(bookSelectors.filter);

  const [bookInfo, setBookInfo] = useState<GetBookInfoItem>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [reviewRevision, setReviewRevision] = useState(0);

  const refreshReviews = () => {
    setAttempt((value) => value + 1);
    setReviewRevision((value) => value + 1);
  };

  const bookId = query.get('bookId');
  const { data } = useQuery<{ bookTags: string[] }>(GET_BOOK_TAGS, {
    variables: { bookId },
    skip: !bookId,
    fetchPolicy: 'network-only',
    context: { silent: true },
  });
  const tags = data?.bookTags
    ?.filter((tag) => tag !== 'Прикладная' && tag !== 'Для начинающих')
    .slice(0, 11);

  const [getBookInfo] = useLazyQuery<GetBookInfo>(GET_BOOK_INFO, {
    fetchPolicy: 'network-only',
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    getBookInfo({ variables: { bookId } })
      .then((res) => {
        if (!active) return;
        if (res.error) throw res.error;
        setLoading(false);
        setBookInfo(res.data?.bookById[0]);
      })
      .catch(() => {
        if (!active) return;
        setLoading(false);
        setError(true);
      });

    return () => {
      active = false;
    };
  }, [getBookInfo, attempt, bookId]);

  useEffect(() => {
    if (bookInfo?.id !== bookId || !['#description', '#reviews', '#quotes'].includes(location.hash))
      return;
    const section = document.getElementById(location.hash.slice(1));
    if (!section) return;
    const align = () => section.scrollIntoView?.();

    align();
    if (typeof ResizeObserver === 'undefined') return;

    // Reviews and ads above the target finish loading independently.
    const observer = new ResizeObserver(align);
    observer.observe(section.parentElement!);
    const controller = new AbortController();
    const stop = () => {
      observer.disconnect();
      controller.abort();
    };

    for (const event of ['pointerdown', 'keydown', 'wheel', 'touchstart']) {
      window.addEventListener(event, stop, { signal: controller.signal, passive: true });
    }

    return stop;
  }, [bookId, bookInfo?.id, location.hash]);

  useEffect(() => {
    const update = () => setAttempt((value) => value + 1);
    window.addEventListener('shelves-updated', update);

    return () => window.removeEventListener('shelves-updated', update);
  }, []);

  const saveWanted = useCallback(async (id: string, wanted: boolean) => {
    setBookmarkBusy(true);
    try {
      await instanceAxios.put(`/user/wanted-books/${id}`, wanted, {
        headers: { 'Content-Type': 'application/json' },
      });
      setBookInfo((previous) =>
        previous?.id === id ? { ...previous, isWanted: wanted } : previous,
      );
    } catch {
      /* The API interceptor reports the error. */
    } finally {
      setBookmarkBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!user || loading || error || !bookInfo || bookInfo.id !== bookId) return;
    if (pendingBookAction(bookInfo.id, 'wanted', location.hash)) {
      if (!bookInfo.isWanted) {
        if (attemptedBookmark.current !== location.hash) {
          attemptedBookmark.current = location.hash;
          void saveWanted(bookInfo.id, true);
        }

        return;
      }

      takeBookAction(bookInfo.id, 'wanted', location.hash);
    } else if (!bookInfo.isActiveBook || !takeBookAction(bookInfo.id, 'read', location.hash)) {
      return;
    }

    navigate(location.pathname + location.search, { replace: true });
  }, [bookId, bookInfo, error, loading, location, navigate, saveWanted, user]);

  if (loading && bookInfo?.id !== bookId) return <CustomSpin loading={loading} />;
  if (error)
    return (
      <div>
        {translate('Could not load this book.')}{' '}
        <Button onClick={() => setAttempt(attempt + 1)}>{translate('Try again')}</Button>
      </div>
    );
  if (bookInfo === undefined)
    return (
      <div>
        {translate('Book not found.')}{' '}
        <Link to={ROUT_PAGE_NAME.ALL_BOOKS}>{translate('Explore the library')}</Link>
      </div>
    );

  const onTagClick = (categoryId: string, categoryTitle: string) => {
    dispatch(
      updateBookFilter({
        ...bookFilter,
        categories: [{ value: categoryId, label: categoryTitle }],
      }),
    );

    navigate(ROUT_PAGE_NAME.ALL_BOOKS);
  };

  const onAddActiveBookSuccess = () => {
    setAttempt((value) => value + 1);
  };

  return (
    <div className={styles.page}>
      <Card className="page-card">
        <Title level={2} style={{ marginTop: 0 }}>
          {bookInfo.title}
        </Title>
        <div className={styles.hero}>
          <div className={styles.coverWrap}>
            <BookCover
              fullSize
              className={styles.cover}
              personalCoverUrl={bookInfo.personalCoverUrl}
              coverUrl={bookInfo.coverUrl}
              openLibraryCoverId={bookInfo.openLibraryCoverId}
              alt={bookInfo.title}
            />
            {!bookInfo.personalCoverUrl && <GoogleBooksCredit coverUrl={bookInfo.coverUrl} />}
          </div>

          <div>
            <Space direction="vertical" size={14} style={{ width: '100%' }}>
              <div className={styles.metaTop}>
                <Rate value={bookInfo.averageRating} disabled allowHalf />
                {!!bookInfo.bookOpinionsCount && (
                  <Text>{`${bookInfo.averageRating?.toFixed(1)} / 5`}</Text>
                )}
                <a href="#reviews">
                  {bookInfo.bookOpinionsCount} {ratingUnit(bookInfo.bookOpinionsCount)} читателей
                </a>
              </div>

              <div>
                <Text className={styles.authors}>
                  {bookInfo.bookAuthors.map(({ author }, index) => (
                    <React.Fragment key={author.id}>
                      {index > 0 && ', '}
                      <Link
                        to={ROUT_PAGE_NAME.ALL_BOOKS}
                        onClick={() =>
                          dispatch(
                            updateBookFilter({
                              averageRatingFrom: 0,
                              averageRatingTo: 5,
                              categories: [],
                              author: {
                                value: author.id,
                                label: `${author.firstName} ${author.surname}`,
                              },
                            }),
                          )
                        }
                      >
                        {author.firstName} {author.surname}
                      </Link>
                    </React.Fragment>
                  ))}
                </Text>
              </div>

              <Space size={[8, 8]} wrap>
                {bookInfo.bookCategories?.map((c) => (
                  <Tag
                    key={c.category.id}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        onTagClick(c.category.id, c.category.title);
                      }
                    }}
                    onClick={() => onTagClick(c.category.id, c.category.title)}
                    className={styles.categoryTag}
                  >
                    {c.category.title}
                  </Tag>
                ))}
              </Space>

              {!!tags?.length && (
                <section aria-labelledby="book-tags">
                  <Text id="book-tags" strong>
                    Метки
                  </Text>
                  <TopicTags tags={tags} />
                </section>
              )}

              <div className={styles.actions}>
                <Button
                  aria-label={translate(
                    bookInfo.isWanted ? 'Remove from want to read' : 'Add to want to read',
                  )}
                  aria-pressed={!!bookInfo.isWanted}
                  loading={bookmarkBusy}
                  type={bookInfo.isWanted ? 'primary' : 'default'}
                  icon={
                    <svg
                      aria-hidden="true"
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill={bookInfo.isWanted ? 'currentColor' : 'none'}
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M6 3h12v18l-6-4-6 4z" />
                    </svg>
                  }
                  onClick={async () => {
                    if (!user) {
                      navigate('/login', {
                        state: { returnTo: bookActionReturnTo(bookInfo.id, 'wanted') },
                      });

                      return;
                    }

                    await saveWanted(bookInfo.id, !bookInfo.isWanted);
                  }}
                >
                  {translate(
                    bookInfo.isWanted ? 'Remove from want to read' : 'Add to want to read',
                  )}
                </Button>
                {user && <ShelfButton key={`shelves:${bookInfo.id}`} bookId={bookInfo.id} />}
                {bookInfo.isActiveBook ? (
                  <Link to={ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS}>
                    <Button shape="round" type="primary" icon={<CheckOutlined />}>
                      {translate('In your books')}
                    </Button>
                  </Link>
                ) : (
                  <AddActiveBook
                    key={`reading:${bookInfo.id}`}
                    available={!!bookInfo.publicEditionId}
                    bookId={bookInfo.id}
                    onAddActiveBookSuccess={onAddActiveBookSuccess}
                  />
                )}

                {bookInfo.hasOpinion ? (
                  <BookOpinionView
                    onChanged={refreshReviews}
                    trigger={
                      <Button shape="round" icon={<CommentOutlined />}>
                        {translate('View review')}
                      </Button>
                    }
                    bookId={bookInfo.id}
                  />
                ) : (
                  <AddBookOpinion
                    onAddBookOpinion={refreshReviews}
                    trigger={
                      <Button shape="round" icon={<CommentOutlined />}>
                        {translate('Add review')}
                      </Button>
                    }
                    bookId={bookInfo.id}
                  />
                )}
                <TelegramShare kind="book" id={bookInfo.id} />
              </div>
              <div>
                {bookInfo.isbn && <Paragraph>ISBN: {bookInfo.isbn}</Paragraph>}
                <div className={styles.sectionHeading}>
                  <Title id="description" level={3} style={{ margin: 0 }}>
                    {translate('Description')}
                  </Title>
                  {bookInfo.isDescriptionMachineTranslated && (
                    <Tag className={styles.translationTag}>{translate('Machine translation')}</Tag>
                  )}
                </div>
                <Paragraph style={{ whiteSpace: 'pre-line' }}>
                  {descriptionWithLinks(bookInfo.description ?? '')}
                </Paragraph>
              </div>
            </Space>
          </div>
        </div>
      </Card>
      {user && <BookDna key={`${user.id}:${bookInfo.id}`} bookId={bookInfo.id} />}
      <div className={styles.ad}>
        <YandexAd blockId="R-A-20647493-3" />
      </div>
      <nav className={styles.sectionLinks} aria-label={translate('Book sections')}>
        <a href="#description">{translate('Description')}</a>
        <a href="#reviews">{translate('Comments')}</a>
        <a href="#quotes">{translate('Quotes')}</a>
      </nav>

      <BookSection key={`reviews:${bookInfo.id}`} id="reviews" label={translate('Comments')}>
        <header className="section-heading">
          <Title level={4}>{translate('Comments')}</Title>
          {bookInfo.hasOpinion ? (
            <BookOpinionView
              onChanged={refreshReviews}
              bookId={bookInfo.id}
              trigger={<Button icon={<CommentOutlined />}>{translate('View review')}</Button>}
            />
          ) : (
            <AddBookOpinion
              bookId={bookInfo.id}
              onAddBookOpinion={refreshReviews}
              trigger={<Button icon={<CommentOutlined />}>{translate('Add review')}</Button>}
            />
          )}
        </header>
        <BookComments bookId={bookInfo.id} revision={reviewRevision} onChanged={refreshReviews} />
      </BookSection>
      <BookSection key={`quotes:${bookInfo.id}`} id="quotes" label={translate('Quotes')}>
        <Quotes bookId={bookInfo.id} loadMore />
      </BookSection>
    </div>
  );
};

export default BookInfo;
