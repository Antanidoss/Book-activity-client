import { translate, useLanguage } from 'app/language';
import React, { useEffect, useState } from 'react';
import { Button, Empty, Input, Modal, Pagination, Spin, Typography } from 'antd';
import { gql, useQuery } from '@apollo/client';
import DeleteQuote from 'components/common/DeleteQuote';
import { quoteStyle } from 'components/common/quoteStyle';
import { Link } from 'react-router-dom';

const NOTES = gql`
  query BookNotesForActiveBook(
    $skip: Int!
    $take: Int!
    $filter: BookNoteFilterInput
    $activeBookId: UUID!
  ) {
    quoteLocations(activeBookId: $activeBookId) {
      id
      quoteFileVersion
      quoteLocation
    }
    bookNotes(skip: $skip, take: $take, where: $filter, order: { timeOfCreation: DESC }) {
      totalCount
      items {
        id
        note
        isQuote
      }
    }
  }
`;

type Note = { id: string; note: string; isQuote: boolean };

const NotesContent: React.FC<{ activeBookId: string }> = ({ activeBookId }) => {
  useLanguage();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useQuery<{
    bookNotes: { totalCount: number; items: Note[] };
    quoteLocations: { id: string; quoteFileVersion: string; quoteLocation: string }[];
  }>(NOTES, {
    variables: {
      skip: (page - 1) * 20,
      take: 20,
      activeBookId,
      filter: {
        activeBookId: { eq: activeBookId },
        ...(search ? { note: { contains: search } } : {}),
      },
    },
    fetchPolicy: 'network-only',
  });
  const lastPage = Math.max(1, Math.ceil((data?.bookNotes.totalCount ?? 0) / 20));
  useEffect(() => {
    if (!loading && !error && data && page > lastPage) setPage(lastPage);
  }, [data, error, lastPage, loading, page]);

  return (
    <>
      <Input.Search
        aria-label={translate('Search public posts')}
        placeholder={translate('Search public posts')}
        allowClear
        enterButton={translate('Search')}
        onSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
      />
      {loading || (!error && data && page > lastPage) ? (
        <Spin />
      ) : error ? (
        <div>
          {translate('Could not load public posts.')}{' '}
          <Button onClick={() => refetch()}>{translate('Try again')}</Button>
        </div>
      ) : data?.bookNotes.items.length ? (
        <>
          {data.bookNotes.items.map((note) => {
            const location = data.quoteLocations?.find((item) => item.id === note.id);

            return (
              <div key={note.id}>
                <Typography.Paragraph style={{ ...quoteStyle, marginTop: 16 }}>
                  {note.note}
                </Typography.Paragraph>
                {note.isQuote && location && (
                  <Link
                    style={{ marginInlineEnd: 8 }}
                    target="_blank"
                    rel="noopener noreferrer"
                    to={`/reader/${activeBookId}?${new URLSearchParams({ quoteFileVersion: location.quoteFileVersion, quoteLocation: location.quoteLocation })}`}
                  >
                    {translate('Open quote in reader')}
                  </Link>
                )}
                {note.isQuote && (
                  <DeleteQuote
                    id={note.id}
                    onDeleted={() => {
                      if (page > 1 && data.bookNotes.items.length === 1) setPage(page - 1);
                      else void refetch();
                    }}
                  />
                )}
              </div>
            );
          })}
          <Pagination
            hideOnSinglePage
            current={page}
            pageSize={20}
            total={data.bookNotes.totalCount}
            onChange={setPage}
            showSizeChanger={false}
          />
        </>
      ) : (
        <Empty
          description={
            search
              ? translate('No public posts match your search')
              : translate('No public posts yet')
          }
        />
      )}
    </>
  );
};

const BookNotes: React.FC<{ activeBookId: string }> = ({ activeBookId }) => {
  useLanguage();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button onClick={() => setOpen(true)}>{translate('View public posts')}</Button>
      <Modal
        title={translate('Public posts')}
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        destroyOnHidden
      >
        {open && <NotesContent key={activeBookId} activeBookId={activeBookId} />}
      </Modal>
    </>
  );
};

export default BookNotes;
