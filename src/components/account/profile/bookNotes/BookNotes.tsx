import { translate, useLanguage } from 'app/language';
import React from 'react';
import { Card, Col, Empty, Row, Typography } from 'antd';
import { Link } from 'react-router-dom';
import { GetLastBookNotesType } from 'query';
import { quoteStyle } from 'components/common/quoteStyle';

const { Paragraph, Title } = Typography;

const BookNotes: React.FC<{ getLastBookNotes: GetLastBookNotesType }> = (props) => {
  useLanguage();
  const bookNotes = props.getLastBookNotes?.bookNotes?.items;

  if (bookNotes === undefined || bookNotes.length === 0) {
    return (
      <>
        <Title level={3} style={{ marginTop: 0 }}>
          {translate('Latest public posts')}
        </Title>
        <Empty description={translate('No public posts yet')} />
      </>
    );
  }

  return (
    <>
      <Title level={3} style={{ marginTop: 0 }}>
        {translate('Latest public posts')}
      </Title>
      <Row gutter={[20, 20]}>
        {bookNotes.map((n) => (
          <Col xs={24} md={12} key={n.id}>
            <Card
              style={{
                height: '100%',
                borderRadius: 22,
                borderColor: 'rgba(16, 37, 66, 0.08)',
                backgroundColor: quoteStyle.backgroundColor,
                borderLeft: quoteStyle.borderLeft,
              }}
              title={
                <Link to={`/book?bookId=${n.activeBook.book.id}`}>{n.activeBook.book.title}</Link>
              }
            >
              <Paragraph
                style={{
                  ...quoteStyle,
                  backgroundColor: 'transparent',
                  border: 0,
                  padding: 0,
                  marginBottom: 0,
                }}
              >
                {n.note}
              </Paragraph>
            </Card>
          </Col>
        ))}
      </Row>
    </>
  );
};

export default BookNotes;
