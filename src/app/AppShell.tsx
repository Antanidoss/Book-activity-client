import { ThemeButton } from 'app/appearance';
import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Button, Drawer, Grid, Layout, Select } from 'antd';
import { BookOutlined, HomeOutlined, MenuOutlined, ReadOutlined } from '@ant-design/icons';
import { Link, Route, Routes, useLocation, matchPath } from 'react-router-dom';
import Navbar from 'components/navbar';
import Notifications from 'components/notifications';
import { CustomSpin } from 'commonComponents';
import {
  clearCurrentUser,
  commonSelectors,
  setCurrentUser,
  updateAppInitialized,
  useAppDispatch,
  useAppSelector,
  userSelectors,
} from 'store';
import { userApi } from 'api';
import { appRoutes } from './routes';
import styles from './AppShell.module.css';
import { ROLE_NAME, ROUT_PAGE_NAME } from 'common';
import { apolloClient } from 'query/apolloClient';
import {
  advanceSessionGeneration,
  getSessionGeneration,
  SESSION_CHANGED,
  SESSION_ENDED,
  SESSION_RECHECK,
} from '../session';
import { useLanguage } from './language';

const { Sider, Header, Content } = Layout;

export const AppShell: React.FC = () => {
  const { language, setLanguage } = useLanguage();
  const ru = language === 'ru';
  const initialized = useAppSelector(commonSelectors.initialized);
  const authenticated = useAppSelector(userSelectors.isAuthenticated);
  const currentUser = useAppSelector(userSelectors.curUser);
  const location = useLocation();
  const dispatch = useAppDispatch();
  const screens = Grid.useBreakpoint();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sessionVersion, setSessionVersion] = useState(0);
  const adminLogoutStarted = useRef(false);
  const isDesktop = Boolean(screens.lg);
  const isAdmin = currentUser?.roles?.includes(ROLE_NAME.ADMIN) ?? false;

  useEffect(() => {
    try {
      localStorage.removeItem('Authorization');
    } catch {
      /* Storage may be disabled; cookie sessions still work. */
    }

    const clearSession = () => {
      dispatch(clearCurrentUser());
      setSessionVersion((version) => version + 1);
      void apolloClient.clearStore();
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === SESSION_CHANGED) {
        advanceSessionGeneration();
        clearSession();
        dispatch(updateAppInitialized(false));
      }
    };

    const recheck = () => {
      void apolloClient.clearStore();
      dispatch(updateAppInitialized(false));
      setSessionVersion((version) => version + 1);
    };

    window.addEventListener(SESSION_ENDED, clearSession);
    window.addEventListener(SESSION_RECHECK, recheck);
    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener(SESSION_ENDED, clearSession);
      window.removeEventListener(SESSION_RECHECK, recheck);
      window.removeEventListener('storage', onStorage);
    };
  }, [dispatch]);

  useEffect(() => {
    if (initialized) {
      return;
    }

    let active = true;
    const generation = getSessionGeneration();

    userApi
      .getCurrentUser()
      .then((res) => {
        if (!active || generation !== getSessionGeneration()) return;
        if (res.success && res.result) {
          dispatch(setCurrentUser(res.result));

          return;
        }

        dispatch(clearCurrentUser());
      })
      .catch(() => {
        if (active && generation === getSessionGeneration()) dispatch(clearCurrentUser());
      })
      .finally(() => {
        if (active) dispatch(updateAppInitialized(true));
      });

    return () => {
      active = false;
    };
  }, [dispatch, initialized, sessionVersion]);

  useEffect(() => {
    if (isDesktop) {
      setMenuOpen(false);
    }
  }, [isDesktop]);

  useEffect(() => {
    if (!isAdmin) {
      adminLogoutStarted.current = false;

      return;
    }

    if (initialized && !adminLogoutStarted.current) {
      adminLogoutStarted.current = true;
      void userApi.logout().catch(() => {
        /* The API interceptor reports failures; keep the session blocked. */
      });
    }
  }, [initialized, isAdmin]);

  if (!initialized || isAdmin) {
    return <CustomSpin loading />;
  }

  const routeContent = (
    <Suspense fallback={<CustomSpin loading />}>
      <Routes key={sessionVersion}>
        {appRoutes.map((route) => (
          <Route
            key={route.path}
            path={route.path}
            element={
              !authenticated &&
              [
                ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS,
                ROUT_PAGE_NAME.READER,
                ROUT_PAGE_NAME.ACTIVE_BOOK_STATISTIC,
                ROUT_PAGE_NAME.USER_SETTINGS,
              ].includes(route.path) ? (
                <div className="page-card" style={{ padding: 28 }}>
                  <h2>
                    {ru
                      ? 'Войдите, чтобы посмотреть свою читательскую активность'
                      : 'Sign in to see your reading activity'}
                  </h2>
                  <p>
                    {ru
                      ? 'Следите за своими книгами и статистикой чтения.'
                      : 'Keep track of your books and reading statistics.'}
                  </p>
                  <Link
                    to={ROUT_PAGE_NAME.USER_LOGIN}
                    state={{ returnTo: location.pathname + location.search }}
                  >
                    {ru ? 'Войти' : 'Sign in'}
                  </Link>
                </div>
              ) : (
                route.element
              )
            }
          />
        ))}
      </Routes>
    </Suspense>
  );
  if (matchPath(ROUT_PAGE_NAME.READER, location.pathname)) return routeContent;

  const navigation = <Navbar onNavigate={() => setMenuOpen(false)} />;

  return (
    <Layout className={styles.shell}>
      {isDesktop ? (
        <Sider width={280} className={styles.sidebar}>
          {navigation}
        </Sider>
      ) : (
        <Drawer
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          placement="left"
          width={294}
          closable={false}
          className={styles.mobileDrawer}
        >
          {navigation}
        </Drawer>
      )}

      <Layout className={styles.contentLayout}>
        <Header className={styles.header}>
          <div className={styles.brandBlock}>
            {!isDesktop ? (
              <Button
                type="text"
                aria-label={ru ? 'Открыть меню навигации' : 'Open navigation menu'}
                size="large"
                className={styles.mobileMenuButton}
                icon={<MenuOutlined />}
                onClick={() => setMenuOpen(true)}
              />
            ) : null}
            <div className={styles.brandMark}>
              <ReadOutlined />
            </div>
            <div>
              <h1 className={styles.brandTitle}>Book Activity</h1>
            </div>
          </div>
          <div className={styles.headerActions}>
            <ThemeButton />
            <Select
              aria-label={ru ? 'Язык' : 'Language'}
              value={language}
              onChange={setLanguage}
              options={[
                { value: 'en', label: 'English' },
                { value: 'ru', label: 'Русский' },
              ]}
            />
            <Notifications />
          </div>
        </Header>

        <Content className={styles.pageContent}>
          <div
            className={
              matchPath(ROUT_PAGE_NAME.ALL_USERS, location.pathname) ? undefined : styles.pageInner
            }
          >
            {routeContent}
          </div>
        </Content>
        {!isDesktop && (
          <nav
            className={styles.mobileNavigation}
            aria-label={ru ? 'Основная навигация' : 'Main navigation'}
          >
            {[
              { path: ROUT_PAGE_NAME.FEED, label: ru ? 'Лента' : 'Feed', icon: <HomeOutlined /> },
              {
                path: ROUT_PAGE_NAME.ALL_BOOKS,
                label: ru ? 'Библиотека' : 'Library',
                icon: <ReadOutlined />,
              },
              {
                path: ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS,
                label: ru ? 'Мои книги' : 'My books',
                icon: <BookOutlined />,
              },
            ].map(({ path, label, icon }) => (
              <Link
                key={path}
                to={path}
                aria-current={
                  location.pathname === path ||
                  (path === ROUT_PAGE_NAME.ALL_BOOKS &&
                    location.pathname === ROUT_PAGE_NAME.BOOK_INFO)
                    ? 'page'
                    : undefined
                }
              >
                {icon}
                <span>{label}</span>
              </Link>
            ))}
          </nav>
        )}
      </Layout>
    </Layout>
  );
};
