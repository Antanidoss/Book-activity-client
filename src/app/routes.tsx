import React, { lazy } from 'react';
import { Navigate } from 'react-router-dom';
import { ROUT_PAGE_NAME } from 'common';

const RequestBook = lazy(() => import('components/books/RequestBook'));
const AllBooks = lazy(() => import('components/books/allBooks'));
const Login = lazy(() => import('components/account/login'));
const PasswordRecovery = lazy(() => import('components/account/PasswordRecovery'));
const Registration = lazy(() => import('components/account/registration'));
const AllCurUserActiveBooks = lazy(() => import('components/activeBook/allActiveBooks'));
const Profile = lazy(() => import('components/account/profile'));
const AllUsers = lazy(() => import('components/users/allUsers'));
const Reader = lazy(() => import('components/reader'));
const BookInfo = lazy(() => import('components/books/bookInfo'));
const Feed = lazy(() => import('components/feed'));
const PostPage = lazy(() =>
  import('components/feed').then((module) => ({ default: module.PostPage })),
);

export const appRoutes = [
  { path: ROUT_PAGE_NAME.FEED, element: <Feed /> },
  { path: '/post/:id', element: <PostPage /> },
  { path: ROUT_PAGE_NAME.READER, element: <Reader /> },
  {
    path: ROUT_PAGE_NAME.REQUEST_BOOK,
    element: (
      <AllBooks>
        <React.Suspense fallback={null}>
          <RequestBook />
        </React.Suspense>
      </AllBooks>
    ),
  },
  { path: ROUT_PAGE_NAME.ALL_BOOKS, element: <AllBooks /> },
  { path: ROUT_PAGE_NAME.USER_LOGIN, element: <Login /> },
  { path: ROUT_PAGE_NAME.FORGOT_PASSWORD, element: <PasswordRecovery /> },
  { path: ROUT_PAGE_NAME.RESET_PASSWORD, element: <PasswordRecovery reset /> },
  { path: ROUT_PAGE_NAME.USER_REGISTRATION, element: <Registration /> },
  { path: ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS, element: <AllCurUserActiveBooks /> },
  { path: ROUT_PAGE_NAME.USER_PROFILE, element: <Profile /> },
  { path: ROUT_PAGE_NAME.USER_SETTINGS, element: <Profile /> },
  {
    path: ROUT_PAGE_NAME.ACTIVE_BOOK_STATISTIC,
    element: <Navigate to={ROUT_PAGE_NAME.USER_PROFILE} replace />,
  },
  { path: ROUT_PAGE_NAME.ALL_USERS, element: <AllUsers /> },
  { path: ROUT_PAGE_NAME.BOOK_INFO, element: <BookInfo /> },
  { path: '/', element: <Navigate to={ROUT_PAGE_NAME.ALL_BOOKS} replace /> },
  { path: '*', element: <Navigate to={ROUT_PAGE_NAME.ALL_BOOKS} replace /> },
];
