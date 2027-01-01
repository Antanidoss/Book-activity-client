import { ThemeButton } from 'app/appearance';
import { getTourStatus, setTourStatus } from './tourStatus';
import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Alert, Button, Drawer, Grid, Layout } from 'antd';
import { BookOutlined, HomeOutlined, MenuOutlined, ReadOutlined } from '@ant-design/icons';
import { Link, Route, Routes, useLocation, matchPath } from 'react-router-dom';
import { ReadingTimeZoneProvider } from 'components/diary/ReadingTimeZone';
import { SessionRoutes } from './SessionRoutes';
import { TimerProvider } from 'components/readingTimer/TimerProvider';
import { SessionPending } from './sessionPending';
import { NotificationButton } from 'components/notifications/NotificationButton';
import { PostDraftProvider } from 'components/feed/PostDraft';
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
import { getTelegram, TelegramRequest } from '../telegram';
import TelegramConfirmation from 'components/account/TelegramConfirmation';
import { instanceAxios } from 'api/instanceAxios';
import {
  advanceSessionGeneration,
  endSession,
  getSessionGeneration,
  notifyOtherTabs,
  SESSION_CHANGED,
  SESSION_ENDED,
  SESSION_RECHECK,
} from '../session';

const Navbar = React.lazy(() => import('components/navbar'));
const TimerButton = React.lazy(() =>
  import('components/readingTimer').then(({ TimerButton }) => ({ default: TimerButton })),
);
const privateRoutes = [
  ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS,
  ROUT_PAGE_NAME.READER,
  ROUT_PAGE_NAME.ACTIVE_BOOK_STATISTIC,
  ROUT_PAGE_NAME.USER_SETTINGS,
];
const { Sider, Header, Content } = Layout;

export const AppShell: React.FC = () => {
  const initialized = useAppSelector(commonSelectors.initialized);
  const authenticated = useAppSelector(userSelectors.isAuthenticated);
  const currentUser = useAppSelector(userSelectors.curUser);
  const location = useLocation();
  const initialPath = useRef(location.pathname);
  const initialGeneration = useRef(getSessionGeneration());
  const telegram = getTelegram();
  const telegramLogin = useRef<ReturnType<typeof userApi.loginTelegram>>();
  const [pendingLink, setPendingLink] =
    useState<Awaited<ReturnType<typeof userApi.loginTelegram>>>();
  const [telegramFailed, setTelegramFailed] = useState(false);
  const dispatch = useAppDispatch();
  const screens = Grid.useBreakpoint();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sessionVersion, setSessionVersion] = useState(0);
  const [showPublic, setShowPublic] = useState(false);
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

    const recheck = () => {
      advanceSessionGeneration();
      clearSession();
      dispatch(updateAppInitialized(false));
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key !== SESSION_CHANGED) return;
      // Another tab's new cookie may belong to a different Telegram account.
      if (getTelegram()?.initData) endSession();
      else recheck();
    };

    const onSessionEnded = () => {
      clearSession();
      dispatch(updateAppInitialized(true));
    };

    window.addEventListener(SESSION_ENDED, onSessionEnded);
    window.addEventListener(SESSION_RECHECK, recheck);
    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener(SESSION_ENDED, onSessionEnded);
      window.removeEventListener(SESSION_RECHECK, recheck);
      window.removeEventListener('storage', onStorage);
    };
  }, [dispatch]);

  useEffect(() => {
    if (initialized) {
      return;
    }

    // A successful sign-in can supersede an unfinished cookie lookup.
    if (authenticated && initialGeneration.current !== getSessionGeneration()) {
      dispatch(updateAppInitialized(true));

      return;
    }

    let active = true;
    let generation = getSessionGeneration();
    // Let fast session checks avoid a second, anonymous request for the same page.
    const timer = window.setTimeout(() => setShowPublic(true), 120);

    const restore = async () => {
      try {
        if (sessionVersion === 0 && telegram?.initData) {
          // React may restart the effect. Only the first launch may replace the cookie.
          telegramLogin.current ??= userApi.loginTelegram(telegram.initData);
          const launch = await telegramLogin.current;
          if (!active || generation !== getSessionGeneration()) return;
          notifyOtherTabs();
          generation = getSessionGeneration();
          await apolloClient.clearStore();
          if (!active || generation !== getSessionGeneration()) return;
          if (!launch.linked) {
            setPendingLink(launch);
            dispatch(clearCurrentUser());

            return;
          }
        }

        const res = await userApi.getCurrentUser();
        if (!active || generation !== getSessionGeneration()) return;
        if (res.success && res.result) {
          if (res.result.registrationSession && !getTourStatus(res.result.id)) {
            setTourStatus(res.result.id, 'pending');
          }

          dispatch(setCurrentUser(res.result));

          return;
        }

        dispatch(clearCurrentUser());
      } catch {
        if (active && generation === getSessionGeneration()) {
          if (sessionVersion === 0 && telegram?.initData) setTelegramFailed(true);
          dispatch(clearCurrentUser());
        }
      } finally {
        if (active && generation === getSessionGeneration()) dispatch(updateAppInitialized(true));
      }
    };

    void restore();
    if (sessionVersion === 0) {
      void preloadRoute(initialPath.current)?.catch(() => {});
    }

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [dispatch, initialized, sessionVersion, authenticated, telegram?.initData]);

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

  const matches = (path: string) => matchPath(path, location.pathname);
  const signingIn = matches(ROUT_PAGE_NAME.USER_LOGIN) || matches(ROUT_PAGE_NAME.USER_REGISTRATION);
  const accountForm =
    signingIn || matches(ROUT_PAGE_NAME.FORGOT_PASSWORD) || matches(ROUT_PAGE_NAME.RESET_PASSWORD);
  const needsSession =
    privateRoutes.some(matches) ||
    matches(ROUT_PAGE_NAME.REQUEST_BOOK) ||
    (matches(ROUT_PAGE_NAME.ALL_USERS) && history.state?.readers?.viewer) ||
    (matches(ROUT_PAGE_NAME.USER_PROFILE) && !new URLSearchParams(location.search).get('userId'));
  const canStart =
    !telegram &&
    sessionVersion === 0 &&
    !authenticated &&
    (accountForm || (showPublic && !needsSession));
  if (telegramFailed) {
    return (
      <Alert
        type="error"
        message="Не удалось проверить вход через Telegram. Откройте мини-приложение заново."
      />
    );
  }

  if (isAdmin || (!initialized && !canStart)) {
    return <CustomSpin loading />;
  }

  // Keep the search fields and open filters mounted while switching to personal results.
  const keepInput =
    accountForm ||
    matches(ROUT_PAGE_NAME.ALL_BOOKS) ||
    matches(ROUT_PAGE_NAME.REQUEST_BOOK) ||
    matches(ROUT_PAGE_NAME.ALL_USERS);
  const telegramGuest = initialized && !authenticated && !!telegram?.initData;
  const linkState = { returnTo: location.pathname + location.search };
  if (
    telegram &&
    currentUser &&
    !currentUser.isDemo &&
    !accountForm &&
    pendingLink?.telegram &&
    sessionVersion === 0
  ) {
    const dismiss = () => setPendingLink(undefined);

    return (
      <TelegramConfirmation
        userName={currentUser.userName}
        telegram={pendingLink.telegram}
        onCancel={dismiss}
        onConfirm={async () => {
          await instanceAxios.post('/user/telegram/link', {
            initData: telegram.initData,
            userId: currentUser.id,
          });
          dismiss();
        }}
      />
    );
  }

  const routeContent = (
    <Suspense fallback={<CustomSpin loading />}>
      {telegramGuest && !accountForm && (
        <section className={`page-card ${styles.telegramWelcome}`}>
          <h2>Добро пожаловать в Book Activity!</h2>
          <p>Уже есть аккаунт? Войдите, чтобы открыть свои книги и связать профиль с Telegram.</p>
          <Link to={ROUT_PAGE_NAME.USER_LOGIN} state={linkState}>
            Войти в существующий аккаунт
          </Link>
          <Link to={ROUT_PAGE_NAME.USER_REGISTRATION} state={linkState}>
            Создать новый аккаунт
          </Link>
        </section>
      )}
      {telegramGuest && signingIn && (
        <Alert type="info" message="После входа вы сможете подтвердить привязку Telegram." />
      )}
      <Routes key={keepInput ? sessionVersion : currentUser?.id}>
        {appRoutes.map((route) => (
          <Route
            key={route.path}
            path={route.path}
            element={
              !authenticated && privateRoutes.includes(route.path) ? (
                telegramGuest ? null : (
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
                )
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
            {authenticated && !signingIn && (
              <Suspense fallback={null}>
                <TimerButton />
              </Suspense>
            )}
            <ThemeButton />
            {initialized && <NotificationButton authenticated={authenticated} />}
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

  return (
    <SessionRoutes key={sessionVersion} readerId={currentUser?.id}>
      <TimerProvider enabled={authenticated && !signingIn}>
        <ReadingTimeZoneProvider enabled={authenticated && !accountForm}>
          <PostDraftProvider>
            <TelegramRequest.Provider value={pendingLink?.browserRequest}>
              <SessionPending.Provider value={!initialized}>{content}</SessionPending.Provider>
            </TelegramRequest.Provider>
          </PostDraftProvider>
        </ReadingTimeZoneProvider>
      </TimerProvider>
    </SessionRoutes>
  );
};
