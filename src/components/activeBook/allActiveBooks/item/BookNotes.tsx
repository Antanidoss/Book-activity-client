import { translate, useLanguage } from 'app/language';
import React, { useState } from 'react';
import { Button, Empty, Input, Modal, Pagination, Spin, Typography } from 'antd';
import { gql, useQuery } from '@apollo/client';

const NOTES = gql`
  query BookNotesForActiveBook($skip: Int!, $take: Int!, $filter: BookNoteFilterInput) {
    bookNotes(skip: $skip, take: $take, where: $filter, order: { timeOfCreation: DESC }) {
      totalCount
      items {
        id
        note
        noteColor
        noteTextColor
      }
    }
  }
`;

type Note = { id: string; note: string; noteColor: string; noteTextColor: string };

const NotesContent: React.FC<{ activeBookId: string }> = ({ activeBookId }) => {
  useLanguage();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { data, loading, error, refetch } = useQuery<{
    bookNotes: { totalCount: number; items: Note[] };
  }>(NOTES, {
    variables: {
      skip: (page - 1) * 20,
      take: 20,
      filter: {
        activeBookId: { eq: activeBookId },
        ...(search ? { note: { contains: search } } : {}),
      },
    },
    fetchPolicy: 'network-only',
  });
  return (
    <>
      <Input.Search
        aria-label={translate("Search public posts")}
        placeholder={translate("Search public posts")}
        allowClear
        enterButton={translate("Search")}
        onSearch={(value) => {
          setSearch(value);
          setPage(1);
        }}
      />
      {loading ? (
        <Spin />
      ) : error ? (
        <div>{translate("Could not load public posts.")} <Button onClick={() => refetch()}>{translate("Try again")}</Button>
        </div>
      ) : data?.bookNotes.items.length ? (
        <>
          {data.bookNotes.items.map((note) => (
            <Typography.Paragraph
              key={note.id}
              style={{
                whiteSpace: 'pre-wrap',
                background: note.noteColor,
                color: note.noteTextColor,
                padding: 16,
                marginTop: 16,
              }}
            >
              {note.note}
            </Typography.Paragraph>
          ))}
          <Pagination hideOnSinglePage
            current={page}
            pageSize={20}
            total={data.bookNotes.totalCount}
            onChange={setPage}
            showSizeChanger={false}
          />
        </>
      ) : (
        <Empty description={search ? translate("No public posts match your search") : translate("No public posts yet")} />
      )}
    </>
  );
};

const BookNotes: React.FC<{ activeBookId: string }> = ({ activeBookId }) => {
  useLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{translate("View public posts")}</Button>
      <Modal
        title={translate("Public posts")}
        open={open}
        onCancel={() => setOpen(false)}
        footer={null}
        destroyOnHidden
      >
        {open && <NotesContent activeBookId={activeBookId} />}
      </Modal>
    </>
  );
};
export default BookNotes;
