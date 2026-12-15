import React, { useEffect, useState } from 'react';
import { Button, Empty, List, Space, Spin, Typography } from 'antd';
import { bookRequests, type BookRequest, type RequestPage } from 'api/bookRequests';
import AddBook from './addBook';
import ExistingRequestBook from './ExistingRequestBook';

const pageSize = 20;

function Details({ request }: { request: BookRequest }) {
  return (
    <Space direction="vertical" size={0}>
      {request.title && <Typography.Text strong>{request.title}</Typography.Text>}
      {request.author && <span>Автор: {request.author}</span>}
      {request.isbn && <span>ISBN: {request.isbn}</span>}
      <Typography.Text type="secondary">
        {new Date(request.submittedAt).toLocaleString('ru-RU')}
      </Typography.Text>
    </Space>
  );
}

export default function BookRequests() {
  const [page, setPage] = useState<RequestPage>();
  const [skip, setSkip] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState(false);
  const [review, setReview] = useState<{ request: BookRequest; create: boolean }>();

  useEffect(() => {
    let active = true;
    setPage(undefined);
    setError(false);
    bookRequests
      .pending(skip)
      .then((result) => {
        if (!active) return;
        if (!result.items.length && skip) setSkip(Math.max(0, skip - pageSize));
        else setPage(result);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
    };
  }, [skip, attempt]);

  function back() {
    setReview((current) => (current === review ? undefined : current));
    setAttempt((value) => value + 1);
  }

  if (review)
    return (
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <Button onClick={back}>К списку заявок</Button>
        <Details request={review.request} />
        {review.create ? (
          <AddBook request={review.request} onSaved={back} />
        ) : (
          <ExistingRequestBook request={review.request} onSaved={back} />
        )}
      </Space>
    );

  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Button onClick={() => setAttempt((value) => value + 1)}>Обновить список</Button>
      {error && <p role="alert">Не удалось загрузить заявки. Обновите список.</p>}
      {!error && !page && <Spin />}
      {page && (
        <List
          rowKey="id"
          dataSource={page.items}
          locale={{ emptyText: <Empty description="Нет заявок на рассмотрении" /> }}
          renderItem={(request) => (
            <List.Item>
              <Space direction="vertical">
                <Details request={request} />
                <Space wrap>
                  <Button type="primary" onClick={() => setReview({ request, create: true })}>
                    Создать книгу
                  </Button>
                  <Button onClick={() => setReview({ request, create: false })}>
                    Книга уже добавлена
                  </Button>
                </Space>
              </Space>
            </List.Item>
          )}
        />
      )}
      <Space>
        {skip > 0 && (
          <Button onClick={() => setSkip(Math.max(0, skip - pageSize))}>Предыдущие заявки</Button>
        )}
        {page?.hasMore && (
          <Button onClick={() => setSkip(skip + page.items.length)}>Следующие заявки</Button>
        )}
      </Space>
    </Space>
  );
}
