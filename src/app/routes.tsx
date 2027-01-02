import React, { lazy } from 'react';
import { matchPath, Navigate } from 'react-router-dom';
import { ROUT_PAGE_NAME } from 'common';

function page(path: string, load: () => Promise<{ default: React.ComponentType }>) {
  const Page = lazy(load);

  return { path, element: <Page />, preload: load };
}

const loadBooks = () => import('components/books/allBooks');
const loadRequest = () => import('components/books/RequestBook');
const loadProfile = () => import('components/account/profile');
const loadRecovery = () => import('components/account/PasswordRecovery');
const RequestBook = lazy(loadRequest);
const AllBooks = lazy(loadBooks);
const Profile = lazy(loadProfile);
const PasswordRecovery = lazy(loadRecovery);

export const appRoutes = [
  page(ROUT_PAGE_NAME.FEED, () => import('components/feed')),
  page('/post/:id', () =>
    import('components/feed').then(({ PostPage }) => ({ default: PostPage })),
  ),
  page(ROUT_PAGE_NAME.READER, () => import('components/reader')),
  {
    path: ROUT_PAGE_NAME.REQUEST_BOOK,
    preload: () => Promise.all([loadBooks(), loadRequest()]),
    element: (
      <AllBooks>
        <React.Suspense fallback={null}>
          <RequestBook />
        </React.Suspense>
      </AllBooks>
    ),
  },
  { path: ROUT_PAGE_NAME.ALL_BOOKS, element: <AllBooks />, preload: loadBooks },
  page(ROUT_PAGE_NAME.USER_LOGIN, () => import('components/account/login')),
  { path: ROUT_PAGE_NAME.FORGOT_PASSWORD, element: <PasswordRecovery />, preload: loadRecovery },
  {
    path: ROUT_PAGE_NAME.RESET_PASSWORD,
    element: <PasswordRecovery reset />,
    preload: loadRecovery,
  },
  page(ROUT_PAGE_NAME.USER_REGISTRATION, () => import('components/account/registration')),
  page(ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS, () => import('components/activeBook/allActiveBooks')),
  { path: ROUT_PAGE_NAME.USER_PROFILE, element: <Profile />, preload: loadProfile },
  { path: ROUT_PAGE_NAME.USER_SETTINGS, element: <Profile />, preload: loadProfile },
  {
    path: ROUT_PAGE_NAME.ACTIVE_BOOK_STATISTIC,
    element: <Navigate to={`${ROUT_PAGE_NAME.USER_PROFILE}?tab=statistics`} replace />,
    preload: loadProfile,
  },
  page(ROUT_PAGE_NAME.ALL_USERS, () => import('components/users/allUsers')),
  page(ROUT_PAGE_NAME.BOOK_INFO, () => import('components/books/bookInfo')),
  { path: '/', element: <Navigate to={ROUT_PAGE_NAME.ALL_BOOKS} replace />, preload: loadBooks },
  { path: '*', element: <Navigate to={ROUT_PAGE_NAME.ALL_BOOKS} replace />, preload: loadBooks },
];

export function preloadRoute(pathname: string) {
  return appRoutes.find((route) => matchPath(route.path, pathname))?.preload();
}
