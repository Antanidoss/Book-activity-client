import React, { useState } from 'react';
import { useQuery } from '@apollo/client';
import { Button, Card, Col, Empty, Pagination, Row } from 'antd';
import { Link } from 'react-router-dom';
import { translate } from 'app/language';
import { ROUT_PAGE_NAME } from 'common';
import { CustomSpin } from 'commonComponents';
import { GET_WANTED_BOOKS } from 'query';
import { ProfileBook } from 'query/users/models';
import { userSelectors, useAppSelector } from 'store';

export default function WantedBooks() {
  const user = useAppSelector(userSelectors.curUser);
  const [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useQuery<{ wantedBooks: { totalCount: number; items: ProfileBook[] } }>(GET_WANTED_BOOKS, {
    variables: { userId: user?.id, skip: (page - 1) * 10, take: 10 }, skip: !user?.id, fetchPolicy: 'network-only',
  });
  if (loading) return <CustomSpin loading />;
  if (error) return <Empty description={translate('Could not load your books.')}><Button onClick={() => void refetch()}>{translate('Try again')}</Button></Empty>;
  const books = data?.wantedBooks.items ?? [];
  if (!books.length) return <Empty description={translate('You have no books yet')}><Link to={ROUT_PAGE_NAME.ALL_BOOKS}>{translate('Explore the library')}</Link></Empty>;
  return <><Row gutter={[24, 24]}>{books.map(book => <Col xs={24} sm={12} xl={8} key={book.id}>
    <Card cover={book.imageDataBase64 && <Link to={`${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${book.id}`}><img style={{ width: '100%', height: 260, objectFit: 'contain' }} src={`data:image/png;base64,${book.imageDataBase64}`} alt={book.title} /></Link>}>
      <Link to={`${ROUT_PAGE_NAME.BOOK_INFO}?bookId=${book.id}`}>{book.title}</Link>
    </Card>
  </Col>)}</Row>{(data?.wantedBooks.totalCount ?? 0) > 10 && <Pagination current={page} pageSize={10} total={data?.wantedBooks.totalCount} showSizeChanger={false} onChange={setPage} />}</>;
}
