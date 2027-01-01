import { translate } from 'app/language';
import { Button, Card, Drawer, Grid, Menu, Typography } from 'antd';
import {
  AppstoreOutlined,
  BookOutlined,
  EditOutlined,
  InboxOutlined,
  MenuOutlined,
  ReadOutlined,
  TagsOutlined,
  UserAddOutlined,
} from '@ant-design/icons';
import React, { useEffect, useState } from 'react';
import AddBook from './addBook';
import AddAuthor from './addAuthor';
import AddCategory from './addCategory';
import EditBook from './EditBook';
import BookRequests from './BookRequests';
import StoryManager from './StoryManager';
import { useAppSelector, userSelectors } from 'store';
import { ROLE_NAME } from 'common';
import { instanceAxios } from 'api/instanceAxios';
import styles from './index.module.css';

const { Paragraph, Title } = Typography;
const sections = [
  {
    key: 'add-book',
    label: translate('Add Book'),
    icon: <BookOutlined aria-hidden="true" />,
    content: <AddBook />,
  },
  {
    key: 'edit-book',
    label: translate('Edit Book'),
    icon: <EditOutlined aria-hidden="true" />,
    content: <EditBook />,
  },
  {
    key: 'requests',
    label: 'Заявки на добавление книг',
    icon: <InboxOutlined aria-hidden="true" />,
    content: <BookRequests />,
  },
  {
    key: 'authors',
    label: translate('Add Author'),
    icon: <UserAddOutlined aria-hidden="true" />,
    content: <AddAuthor />,
  },
  {
    key: 'categories',
    label: translate('Add Category'),
    icon: <TagsOutlined aria-hidden="true" />,
    content: <AddCategory />,
  },
  {
    key: 'stories',
    label: 'Истории',
    icon: <ReadOutlined aria-hidden="true" />,
    content: <StoryManager />,
  },
  {
    key: 'background-jobs',
    label: translate('Background job administration'),
    icon: <AppstoreOutlined aria-hidden="true" />,
    content: (
      <Typography.Link href={instanceAxios.getUri({ url: '/hangfire/recurring' })}>
        {translate('Open Hangfire Dashboard')}
      </Typography.Link>
    ),
  },
];

const AdministrationMain: React.FC = () => {
  const user = useAppSelector(userSelectors.curUser);
  const desktop = Grid.useBreakpoint().md;
  const [menuOpen, setMenuOpen] = useState(false);
  // Keep previously opened forms mounted so switching sections preserves drafts.
  const [visited, setVisited] = useState([sections[0].key]);
  const active = visited[visited.length - 1];

  useEffect(() => {
    if (desktop) setMenuOpen(false);
  }, [desktop]);

  if (!user?.roles?.includes(ROLE_NAME.ADMIN)) {
    return (
      <Card>
        <Title level={2}>{translate('Access denied')}</Title>
        <Paragraph>{translate('This page requires an administrator account.')}</Paragraph>
      </Card>
    );
  }

  const navigation = (
    <nav aria-label="Разделы админки">
      <Menu
        mode="inline"
        inlineIndent={12}
        selectedKeys={[active]}
        className={styles.menu}
        items={sections.map(({ key, label, icon }) => ({
          key,
          label,
          icon,
          'aria-current': key === active ? 'page' : undefined,
        }))}
        onClick={({ key }) => {
          setVisited((previous) => [...previous.filter((id) => id !== key), key]);
          setMenuOpen(false);
        }}
      />
    </nav>
  );

  return (
    <div className={styles.page}>
      <Card className="page-card">
        <Title level={2} style={{ marginTop: 0, marginBottom: 8 }}>
          {translate('Administration')}
        </Title>
        <Paragraph style={{ marginBottom: 0 }}>
          {translate('Manage catalog data from a cleaner workspace for books and authors.')}
        </Paragraph>
      </Card>

      <div className={styles.workspace}>
        {desktop ? (
          <aside className={styles.sidebar}>
            <Card size="small">{navigation}</Card>
          </aside>
        ) : (
          <div>
            <Button
              icon={<MenuOutlined aria-hidden="true" />}
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
            >
              Разделы админки
            </Button>
            <Drawer
              title="Разделы админки"
              placement="left"
              width="min(300px, 90vw)"
              open={menuOpen}
              onClose={() => setMenuOpen(false)}
              styles={{ body: { padding: 12 } }}
            >
              {navigation}
            </Drawer>
          </div>
        )}

        <Card className={styles.content}>
          {sections
            .filter((section) => visited.includes(section.key))
            .map((section) => (
              <section key={section.key} aria-label={section.label} hidden={active !== section.key}>
                {section.content}
              </section>
            ))}
        </Card>
      </div>
    </div>
  );
};

export default AdministrationMain;
