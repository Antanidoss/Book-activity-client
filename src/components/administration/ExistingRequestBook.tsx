import React, { useState } from 'react';
import { gql, useQuery } from '@apollo/client';
import { Button, Empty, Input, Radio, Space, Spin, message } from 'antd';
import { bookRequests, type BookRequest } from 'api/bookRequests';
import type { GetBooksItem } from 'query';

const FIND_BOOKS = gql`
  query FindRequestedBook($term: String!, $skip: Int!) {
    books(skip: $skip, take: 10, search: $term, sort: NEWEST) {
      totalCount
      items {
        id
        title
        isbn
        bookAuthors {
          author {
            firstName
            surname
          }
        }
      }
    }
  }
`;

type Candidate = Pick<GetBooksItem, 'id' | 'title' | 'isbn' | 'bookAuthors'>;

export default function ExistingRequestBook({
  request,
  onSaved,
}: {
  request: BookRequest;
  onSaved: () => void;
}) {
  const [term, setTerm] = useState(request.isbn || request.title || request.author || '');
  const [skip, setSkip] = useState(0);
  const [selected, setSelected] = useState('');
  const [saving, setSaving] = useState(false);
  const { data, loading, error, refetch } = useQuery<{
    books: { totalCount: number; items: Candidate[] };
  }>(FIND_BOOKS, {
    variables: { term, skip },
    skip: !term,
    fetchPolicy: 'network-only',
  });

  function changePage(offset: number) {
    setSelected('');
    setSkip(offset);
  }

  async function save() {
    if (!selected || saving) return;
    setSaving(true);
    try {
      await bookRequests.useExisting(request.id, selected);
      message.success('Заявка обработана.');
      onSaved();
    } catch {
      // The API interceptor reports the error.
    } finally {
      setSaving(false);
    }
  }

  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Input.Search
        disabled={saving}
        aria-label="Найти книгу в каталоге"
        placeholder="Название, автор или ISBN"
        defaultValue={term}
        enterButton="Найти"
        onSearch={(value) => {
          changePage(0);
          setTerm(value.trim());
        }}
      />
      {loading && <Spin />}
      {error && <Button onClick={() => void refetch().catch(() => {})}>Повторить поиск</Button>}
      {!loading && !error && term && data && (
        <>
          {data.books.items.length ? (
            <Radio.Group
              disabled={saving}
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
            >
              <Space direction="vertical">
                {data.books.items.map((book) => (
                  <Radio key={book.id} value={book.id}>
                    {[
                      book.title,
                      book.bookAuthors
                        .map(({ author }) => author.firstName + ' ' + author.surname)
                        .join(', '),
                      book.isbn,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Radio>
                ))}
              </Space>
            </Radio.Group>
          ) : (
            <Empty description="Книги не найдены" />
          )}
          <Space>
            {skip > 0 && (
              <Button disabled={saving} onClick={() => changePage(skip - 10)}>
                Назад
              </Button>
            )}
            {skip + 10 < data.books.totalCount && (
              <Button disabled={saving} onClick={() => changePage(skip + 10)}>
                Далее
              </Button>
            )}
          </Space>
          <Button type="primary" disabled={!selected} loading={saving} onClick={save}>
            Подтвердить выбор
          </Button>
        </>
      )}
    </Space>
  );
}
