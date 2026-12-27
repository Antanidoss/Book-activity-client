import { Input, Tabs, Typography } from 'antd';
import { useEffect, useState } from 'react';
import { translate } from 'app/language';
import { useLoginRedirect } from 'app/useLoginRedirect';
import { userSelectors, useAppSelector } from 'store';
import Directory, { type ReaderReturn } from './Directory';
import ReaderPicks from './ReaderPicks';
import styles from './index.module.css';

export default function AllUsers() {
  const viewer = useAppSelector(userSelectors.userId);
  const login = useLoginRedirect();
  const [saved, setSaved] = useState<ReaderReturn | undefined>(() => {
    const entry = history.state?.readers;

    return entry?.viewer === viewer ? entry : undefined;
  });
  const [selected, setTab] = useState(saved?.tab);
  const tab = selected ?? (viewer ? 'picks' : 'all');
  const [input, setInput] = useState(saved?.search ?? '');
  const [search, setSearch] = useState(input);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(input.trim()), 300);

    return () => clearTimeout(timer);
  }, [input]);

  const changeTab = (key: string) => {
    if (key === 'picks' && !viewer) return login();
    setSaved(undefined);
    setTab(key);
    setInput('');
    setSearch('');
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <Typography.Title level={2} style={{ margin: 0 }}>
          {translate('Readers')}
        </Typography.Title>
        <Input.Search
          className={styles.search}
          aria-label={translate('Search readers by name, nickname or completed book')}
          placeholder={translate('Name, nickname or completed book')}
          value={input}
          size="large"
          allowClear
          onChange={({ target }) => {
            setSaved(undefined);
            setInput(target.value);
            if (!target.value.trim()) setSearch('');
          }}
          onSearch={(value) => setSearch(value.trim())}
        />
      </div>
      <Tabs
        activeKey={search ? 'all' : tab}
        onChange={changeTab}
        destroyOnHidden
        items={[
          {
            key: 'picks',
            label: translate('For you'),
            children: viewer && <ReaderPicks viewer={viewer} />,
          },
          {
            key: 'all',
            label: translate('All readers'),
            children: (
              <Directory
                key={viewer}
                viewer={viewer}
                search={search}
                tab={tab}
                saved={saved?.viewer === viewer ? saved : undefined}
              />
            ),
          },
        ]}
      />
    </div>
  );
}
