import { translate, useLanguage } from 'app/language';
import { Card, Tabs, Typography } from 'antd';
import React from 'react';
import AddBook from './addBook';
import AddAuthor from './addAuthor';
import AddCategory from './addCategory';
import { Link } from 'react-router-dom';
import { ROUT_PAGE_NAME } from 'common';
import { useAppSelector, userSelectors } from 'store';
import { ROLE_NAME } from 'common';

const { Paragraph, Title } = Typography;

const AdministrationMain: React.FC = () => {
  useLanguage();
  const user = useAppSelector(userSelectors.curUser);
  if (!user?.roles?.includes(ROLE_NAME.ADMIN)) {
    return (
      <Card>
        <Title level={2}>{translate('Access denied')}</Title>
        <Paragraph>{translate('This page requires an administrator account.')}</Paragraph>
      </Card>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <Card className="page-card" style={{ padding: 16 }}>
        <Title level={2} style={{ marginTop: 0, marginBottom: 8 }}>
          {translate('Administration')}
        </Title>
        <Paragraph style={{ marginBottom: 0 }}>
          {translate('Manage catalog data from a cleaner workspace for books and authors.')}
        </Paragraph>
      </Card>

      <Card className="page-card">
        <Tabs
          size="large"
          items={[
            { key: '1', label: translate('Add Book'), children: <AddBook /> },
            {
              key: '2',
              label: translate('Edit Book'),
              children: (
                <Paragraph>
                  {translate('Find a book using the')}{' '}
                  <Link to={ROUT_PAGE_NAME.ALL_BOOKS}>{translate('catalogue filters')}</Link>
                  {translate(', then open it to edit.')}
                  <br />
                  <Link to={ROUT_PAGE_NAME.ALL_BOOKS}>
                    {translate('Find a book in the library')}
                  </Link>
                </Paragraph>
              ),
            },
            { key: '3', label: translate('Add Author'), children: <AddAuthor /> },
            { key: '4', label: translate('Add Category'), children: <AddCategory /> },
          ]}
        />
      </Card>
    </div>
  );
};

export default AdministrationMain;
