import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Button, Menu, Image, MenuProps } from 'antd';
import { userApi } from 'api';
import { MenuClickEventHandler, MenuInfo } from 'rc-menu/lib/interface';
import {
  UserOutlined,
  TeamOutlined,
  BookOutlined,
  LoginOutlined,
  HomeOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { userSelectors, useAppSelector } from 'store';
import { ROLE_NAME, ROUT_PAGE_NAME } from 'common';
import styles from './index.module.css';
import { useLanguage } from 'app/language';

type Props = {
  onNavigate?: () => void;
};

const Navbar: React.FC<Props> = ({ onNavigate }) => {
  const { language } = useLanguage();
  const ru = language === 'ru';
  const location = useLocation();
  const navigate = useNavigate();

  const currentUser = useAppSelector(userSelectors.curUser);
  const [loggingOut, setLoggingOut] = useState(false);
  const logout = async () => {
    setLoggingOut(true);
    try {
      if (!(await userApi.logout())) return;
      navigate(ROUT_PAGE_NAME.USER_LOGIN);
      onNavigate?.();
    } catch {
      /* The API displays the error; keep the session available for retry. */
    } finally {
      setLoggingOut(false);
    }
  };

  type MenuItem = Required<MenuProps>['items'][number];

  function getItem(
    label: React.ReactNode,
    key: React.Key,
    icon?: React.ReactNode,
    onClick?: MenuClickEventHandler,
    style?: React.CSSProperties,
    children?: MenuItem[],
    type?: 'group',
  ): MenuItem {
    return {
      key,
      icon,
      onClick,
      style,
      children,
      label,
      type,
    } as MenuItem;
  }

  const onClickMenuItem = (info: MenuInfo) => {
    if (info.key !== location.pathname) {
      navigate(info.key);
      onNavigate?.();
    }
  };

  const items: MenuProps['items'] = [
    getItem(
      ru ? 'Лента' : 'Feed',
      ROUT_PAGE_NAME.FEED,
      React.createElement(HomeOutlined),
      onClickMenuItem,
    ),
    !currentUser
      ? getItem(
          ru ? 'Войти' : 'Login',
          ROUT_PAGE_NAME.USER_LOGIN,
          React.createElement(LoginOutlined),
          onClickMenuItem,
        )
      : null,
    getItem(
      ru ? 'Библиотека' : 'Library',
      ROUT_PAGE_NAME.ALL_BOOKS,
      React.createElement(HomeOutlined),
      onClickMenuItem,
    ),
    getItem(
      ru ? 'Мои книги' : 'Active Books',
      ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS,
      React.createElement(BookOutlined),
      onClickMenuItem,
    ),
    getItem(
      ru ? 'Читатели' : 'Readers',
      ROUT_PAGE_NAME.ALL_USERS,
      React.createElement(TeamOutlined),
      onClickMenuItem,
    ),
    currentUser?.roles?.includes(ROLE_NAME.ADMIN)
      ? getItem(
          ru ? 'Администрирование' : 'Administration',
          ROUT_PAGE_NAME.ADMINISTRATION,
          React.createElement(SettingOutlined),
          onClickMenuItem,
        )
      : null,
  ];

  const accountCard = (
    <>
      {currentUser?.avatarImage ? (
        <Avatar size={52} className={styles.avatar}>
          <Image
            preview={false}
            width={52}
            height={52}
            className={styles.avatarImage}
            src={`data:image/png;base64,${currentUser.avatarImage}`}
          />
        </Avatar>
      ) : (
        <Avatar size={52} icon={<UserOutlined />} className={styles.avatar} />
      )}

      <div>
        <p className={styles.profileName}>
          {currentUser?.userName ?? (ru ? 'Гость' : 'Guest Reader')}
        </p>
        <p className={styles.profileMeta}>
          {currentUser
            ? ru
              ? 'Ваши книги, заметки и статистика'
              : 'Personal shelves, notes, and stats'
            : ru
              ? 'Войдите, чтобы сохранить прогресс'
              : 'Sign in to save progress'}
        </p>
      </div>
    </>
  );

  return (
    <div className={styles.nav}>
      <div className={styles.hero}>
        <p className={styles.eyebrow}>{ru ? 'Книжный клуб' : 'Reading Hub'}</p>
        <h2 className={styles.title}>
          {ru ? 'Читайте с удовольствием.' : 'Shape a better reading routine.'}
        </h2>
        <p className={styles.description}>
          {ru
            ? 'Выбирайте книги, следите за прогрессом и узнавайте, что читают другие.'
            : 'Browse books, keep your progress moving, and see what the community is reading.'}
        </p>
      </div>

      {currentUser ? (
        <Link
          to={ROUT_PAGE_NAME.USER_PROFILE}
          className={`${styles.profileCard} ${styles.profileLink}`}
          aria-label={ru ? 'Открыть профиль' : 'Open profile'}
          aria-current={
            location.pathname === ROUT_PAGE_NAME.USER_PROFILE &&
            (!new URLSearchParams(location.search).get('userId') ||
              new URLSearchParams(location.search).get('userId') === currentUser.id)
              ? 'page'
              : undefined
          }
          onClick={onNavigate}
        >
          {accountCard}
        </Link>
      ) : (
        <div className={styles.profileCard}>{accountCard}</div>
      )}

      <Menu
        theme="dark"
        mode="inline"
        selectedKeys={[location.pathname]}
        items={items}
        className={styles.menu}
      />
      {currentUser && (
        <Button onClick={logout} loading={loggingOut}>
          {ru ? 'Выйти на всех устройствах' : 'Sign out on all devices'}
        </Button>
      )}
    </div>
  );
};

export default Navbar;
