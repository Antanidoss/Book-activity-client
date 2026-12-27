import { ThemeButton } from 'app/appearance';
import { getTourStatus, setTourStatus } from './libraryTour';
import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Button, Drawer, Grid, Layout } from 'antd';
import { BookOutlined, HomeOutlined, MenuOutlined, ReadOutlined } from '@ant-design/icons';
import { Link, Route, Routes, useLocation, matchPath } from 'react-router-dom';
import { ReadingTimeZoneProvider } from 'components/diary/ReadingTimeZone';
import Notifications from 'components/notifications';
import { PostDraftProvider } from 'components/feed/PostDraft';
import { TimerButton, TimerProvider } from 'components/readingTimer';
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
import { appRoutes, preloadRoute } from './routes';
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

const Navbar = React.lazy(() => import('components/navbar'));
const { Sider, Header, Content } = Layout;

export const AppShell: React.FC = () => {
  const initialized = useAppSelector(commonSelectors.initialized);
  const authenticated = useAppSelector(userSelectors.isAuthenticated);
  const currentUser = useAppSelector(userSelectors.curUser);
  const location = useLocation();
  const initialPath = useRef(location.pathname);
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

    const session = userApi.getCurrentUser();
    if (sessionVersion === 0) {
      // Start the session request first so parsing the route cannot delay it.
      void preloadRoute(initialPath.current)?.catch(() => {});
    }

    session
      .then((res) => {
        if (!active || generation !== getSessionGeneration()) return;
        if (res.success && res.result) {
          if (res.result.registrationSession && !getTourStatus(res.result.id)) {
            setTourStatus(res.result.id, 'pending');
          }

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
                <div className="page-card">
                  <h2>{'Войдите, чтобы посмотреть свою читательскую активность'}</h2>
                  <p>{'Следите за своими книгами и статистикой чтения.'}</p>
                  <Link
                    to={ROUT_PAGE_NAME.USER_LOGIN}
                    state={{ returnTo: location.pathname + location.search }}
                  >
                    {'Войти'}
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
  const navigation = (
    <Suspense fallback={<CustomSpin loading />}>
      <Navbar onNavigate={() => setMenuOpen(false)} />
    </Suspense>
  );

  const content = matchPath(ROUT_PAGE_NAME.READER, location.pathname) ? (
    routeContent
  ) : (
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
                aria-label={'Открыть меню навигации'}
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
            <TimerButton />
            <ThemeButton />
            <Notifications />
          </div>
        </Header>

        <Content
          className={styles.pageContent}
          style={
            matchPath(ROUT_PAGE_NAME.ALL_BOOKS, location.pathname) ||
            matchPath(ROUT_PAGE_NAME.REQUEST_BOOK, location.pathname) ||
            matchPath(ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS, location.pathname)
              ? { container: 'catalog / inline-size' }
              : undefined
          }
        >
          <div className={styles.pageInner}>{routeContent}</div>
        </Content>
        {!isDesktop && (
          <nav className={styles.mobileNavigation} aria-label={'Основная навигация'}>
            {[
              { path: ROUT_PAGE_NAME.FEED, label: 'Лента', icon: <HomeOutlined /> },
              {
                path: ROUT_PAGE_NAME.ALL_BOOKS,
                label: 'Библиотека',
                icon: <ReadOutlined />,
              },
              {
                path: ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS,
                label: 'Мои книги',
                icon: <BookOutlined />,
              },
            ].map(({ path, label, icon }) => (
              <Link
                key={path}
                data-tour-nav={path}
                to={path}
                aria-current={
                  location.pathname === path ||
                  (path === ROUT_PAGE_NAME.ALL_BOOKS &&
                    [ROUT_PAGE_NAME.BOOK_INFO, ROUT_PAGE_NAME.REQUEST_BOOK].includes(
                      location.pathname,
                    ))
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

  // Keep the form mounted until sign-in finishes redirecting to the selected book.
  const signingIn = [ROUT_PAGE_NAME.USER_LOGIN, ROUT_PAGE_NAME.USER_REGISTRATION].some((path) =>
    matchPath(path, location.pathname),
  );
  if (!authenticated || signingIn) return content;

  return (
    <TimerProvider key={currentUser?.id}>
      <ReadingTimeZoneProvider>
        <PostDraftProvider key={sessionVersion}>{content}</PostDraftProvider>
      </ReadingTimeZoneProvider>
    </TimerProvider>
  );
};
