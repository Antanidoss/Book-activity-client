import BookCover from 'components/common/BookCover';
import { translate, useLanguage } from 'app/language';
import React, { useEffect, useState } from 'react';
import { Button, Card, Modal, Rate, Space, Tag, Typography } from 'antd';
import { CheckOutlined, CommentOutlined } from '@ant-design/icons';
import { instanceAxios } from 'api';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ROUT_PAGE_NAME, ROLE_NAME } from 'common';
import AddBook from '../../administration/addBook';
import { userSelectors } from 'store';
import { useLazyQuery } from '@apollo/client';
import { useQuery as useLinkQuery } from '../../../hoc/useQuery';
import { GetBookInfo, GetBookInfoItem, GET_BOOK_INFO } from 'query';
import { updateBookFilter, bookSelectors, useAppDispatch, useAppSelector } from 'store';
import AddActiveBook from '../../activeBook/addActiveBook';
import BookOpinionView from '../../bookOpinion/bookOpinionView';
import AddBookOpinion from '../../bookOpinion/addBookOpinion';
import BookComments from './bookComments';
import Quotes from 'components/common/Quotes';
import { CustomSpin } from 'commonComponents';
import styles from './index.module.css';

const { Paragraph, Text, Title } = Typography;

const BookInfo: React.FC = () => {
  useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const user = useAppSelector(userSelectors.curUser);
  const [editing, setEditing] = useState(false);
  const dispatch = useAppDispatch();
  const query = useLinkQuery();

  const bookFilter = useAppSelector(bookSelectors.filter);

  const [bookInfo, setBookInfo] = useState<GetBookInfoItem>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const bookId = query.get('bookId');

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

  if (loading) return <CustomSpin loading={loading} />;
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
      {user?.roles?.includes(ROLE_NAME.ADMIN) && (
        <div>
          <Button onClick={() => setEditing(true)}>{translate('Edit book')}</Button>
        </div>
      )}
      {editing && (
        <Modal
          title={translate('Edit book')}
          open={editing}
          onCancel={() => setEditing(false)}
          footer={null}
          destroyOnClose
          width={900}
        >
          <AddBook
            book={bookInfo}
            onSaved={() => {
              setEditing(false);
              setAttempt((value) => value + 1);
            }}
          />
        </Modal>
      )}
      <Card className="page-card">
        <Title level={2} style={{ marginTop: 0 }}>
          {bookInfo.title}
        </Title>
        <div className={styles.hero}>
          <div className={styles.coverWrap}>
            <BookCover
              className={styles.cover}
              imageDataBase64={bookInfo.imageDataBase64}
              openLibraryCoverId={bookInfo.openLibraryCoverId}
              alt={bookInfo.title}
            />
          </div>

          <div>
            <Space direction="vertical" size={14} style={{ width: '100%' }}>
              <div className={styles.metaTop}>
                <Rate value={bookInfo.averageRating} disabled allowHalf />
                {!!bookInfo.bookOpinionsCount && (
                  <Text>{`${bookInfo.averageRating?.toFixed(1)} / 5`}</Text>
                )}
                <a href="#reviews">
                  {bookInfo.bookOpinionsCount} {translate('community ratings')}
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
                        state: { returnTo: location.pathname + location.search },
                      });

                      return;
                    }

                    setBookmarkBusy(true);
                    try {
                      await instanceAxios.put(
                        `/user/wanted-books/${bookInfo.id}`,
                        !bookInfo.isWanted,
                        { headers: { 'Content-Type': 'application/json' } },
                      );
                      setBookInfo((previous) =>
                        previous?.id === bookInfo.id
                          ? { ...previous, isWanted: !bookInfo.isWanted }
                          : previous,
                      );
                    } catch {
                      /* The API interceptor reports the error. */
                    } finally {
                      setBookmarkBusy(false);
                    }
                  }}
                >
                  {translate(
                    bookInfo.isWanted ? 'Remove from want to read' : 'Add to want to read',
                  )}
                </Button>
                {bookInfo.isActiveBook ? (
                  <Link to={ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS}>
                    <Button shape="round" type="primary" icon={<CheckOutlined />}>
                      {translate('In your books')}
                    </Button>
                  </Link>
                ) : (
                  <AddActiveBook
                    bookId={bookInfo.id}
                    onAddActiveBookSuccess={onAddActiveBookSuccess}
                  />
                )}

                {bookInfo.hasOpinion ? (
                  <BookOpinionView
                    trigger={
                      <Button shape="round" icon={<CommentOutlined />}>
                        {translate('View review')}
                      </Button>
                    }
                    bookId={bookInfo.id}
                  />
                ) : (
                  <AddBookOpinion
                    onAddBookOpinion={() => setAttempt((value) => value + 1)}
                    trigger={
                      <Button shape="round" icon={<CommentOutlined />}>
                        {translate('Add review')}
                      </Button>
                    }
                    bookId={bookInfo.id}
                  />
                )}
              </div>
              <div>
                {bookInfo.isbn && <Paragraph>ISBN: {bookInfo.isbn}</Paragraph>}
                <div className={styles.descriptionHeading}>
                  <Title id="description" level={3} style={{ margin: 0 }}>
                    {translate('Description')}
                  </Title>
                  {bookInfo.isDescriptionMachineTranslated && (
                    <Tag className={styles.translationTag}>{translate('Machine translation')}</Tag>
                  )}
                </div>
                <Paragraph style={{ whiteSpace: 'pre-line' }}>{bookInfo.description}</Paragraph>
              </div>
            </Space>
          </div>
        </div>
      </Card>
      <nav className={styles.sectionLinks} aria-label={translate('Book sections')}>
        <a href="#description">{translate('Description')}</a>
        <a href="#reviews">{translate('Comments')}</a>
        <a href="#quotes">{translate('Quotes')}</a>
      </nav>

      <Card className={`page-card ${styles.description}`}>
        <div id="reviews">
          {bookInfo.hasOpinion ? (
            <BookOpinionView
              bookId={bookInfo.id}
              trigger={<Button icon={<CommentOutlined />}>{translate('View review')}</Button>}
            />
          ) : (
            <AddBookOpinion
              bookId={bookInfo.id}
              onAddBookOpinion={() => setAttempt((value) => value + 1)}
              trigger={<Button icon={<CommentOutlined />}>{translate('Add review')}</Button>}
            />
          )}
          <BookComments key={bookInfo.id} bookId={bookInfo.id} />
        </div>
      </Card>
      <Card className={`page-card ${styles.description}`}>
        <div id="quotes">
          <Quotes key={bookInfo.id} bookId={bookInfo.id} loadMore />
        </div>
      </Card>
    </div>
  );
};

export default BookInfo;
