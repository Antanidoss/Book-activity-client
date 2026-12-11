import React, { useState } from 'react';
import { useLazyQuery } from '@apollo/client';
import { Input, Select, Space, Typography } from 'antd';
import { translate, useLanguage } from 'app/language';
import { GET_BOOKS, GET_BOOK_INFO, GetBooks, GetBookInfo } from 'query';
import AddBook from './addBook';

export default function EditBook() {
  useLanguage();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string>();
  const [findBooks, { data, loading, error }] = useLazyQuery<GetBooks>(GET_BOOKS, {
    fetchPolicy: 'network-only',
  });
  const [loadBook, { data: bookData, loading: loadingBook, error: bookError, refetch }] =
    useLazyQuery<GetBookInfo>(GET_BOOK_INFO, { fetchPolicy: 'network-only' });
  const book = bookData?.bookById[0];

  return (
    <Space direction="vertical" style={{ width: '100%' }}>
      <Typography.Paragraph>
        {translate('Search by book title to edit a book.')}
      </Typography.Paragraph>
      <Input.Search
        aria-label={translate('Book title')}
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        enterButton={translate('Search')}
        loading={loading}
        onSearch={() => {
          setSelected(undefined);
          void findBooks({
            variables: { skip: 0, take: 30, filter: { title: { contains: search.trim() } } },
          });
        }}
      />
      {error && <p role="alert">{translate('Could not load books. Try again.')}</p>}
      {data && (
        <Select
          aria-label={translate('Select a book')}
          style={{ width: '100%' }}
          value={selected}
          placeholder={translate('Select a book')}
          options={data.books.items.map((item) => ({ value: item.id, label: item.title }))}
          onChange={(id) => {
            setSelected(id);
            void loadBook({ variables: { bookId: id } });
          }}
        />
      )}
      {data && data.books.totalCount > 30 && (
        <p>{translate('Refine the search to see more results.')}</p>
      )}
      {loadingBook && <p>{translate('Loading...')}</p>}
      {bookError && <p role="alert">{translate('Could not load this book.')}</p>}
      {selected && book?.id === selected && (
        <AddBook
          key={book.id}
          book={book}
          onSaved={() => {
            void refetch();
          }}
        />
      )}
    </Space>
  );
}
