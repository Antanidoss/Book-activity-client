import { translate } from 'app/language';
import { Card, Tabs, Typography } from 'antd';
import React from 'react';
import AddBook from './addBook';
import AddAuthor from './addAuthor';
import AddCategory from './addCategory';
import EditBook from './EditBook';
import BookRequests from './BookRequests';
import { useAppSelector, userSelectors } from 'store';
import { ROLE_NAME } from 'common';
import { instanceAxios } from 'api/instanceAxios';

const { Paragraph, Title } = Typography;

const AdministrationMain: React.FC = () => {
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
              children: <EditBook />,
            },
            { key: 'requests', label: 'Заявки на добавление книг', children: <BookRequests /> },
            { key: '3', label: translate('Add Author'), children: <AddAuthor /> },
            { key: '4', label: translate('Add Category'), children: <AddCategory /> },
            {
              key: 'background-jobs',
              label: translate('Background job administration'),
              children: (
                <Typography.Link href={instanceAxios.getUri({ url: '/hangfire/recurring' })}>
                  {translate('Open Hangfire Dashboard')}
                </Typography.Link>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
};

export default AdministrationMain;
