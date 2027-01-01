import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Menu, Image, MenuProps } from 'antd';
import { MenuClickEventHandler, MenuInfo } from 'rc-menu/lib/interface';
import {
  UserOutlined,
  TeamOutlined,
  BookOutlined,
  ReadOutlined,
  LoginOutlined,
  HomeOutlined,
  SettingOutlined,
} from '@ant-design/icons';
import { userSelectors, useAppSelector } from 'store';
import { ROUT_PAGE_NAME } from 'common';
import { FeedLabel } from 'components/stories/StoryProvider';
import telegramIcon from 'components/common/telegram.svg';
import styles from './index.module.css';

type Props = {
  onNavigate?: () => void;
};

const Navbar: React.FC<Props> = ({ onNavigate }) => {
  const location = useLocation();
  const navigate = useNavigate();

  const currentUser = useAppSelector(userSelectors.curUser);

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
      'data-tour-nav': key,
      icon,
      onClick,
      style,
      children,
      label,
      type,
    } as MenuItem;
  }

  const onClickMenuItem = (info: MenuInfo) => {
    if (info.key !== location.pathname) navigate(info.key);
    onNavigate?.();
  };

  const items: MenuProps['items'] = [
    getItem(<FeedLabel />, ROUT_PAGE_NAME.FEED, React.createElement(HomeOutlined), onClickMenuItem),
    !currentUser
      ? getItem(
          'Войти',
          ROUT_PAGE_NAME.USER_LOGIN,
          React.createElement(LoginOutlined),
          onClickMenuItem,
        )
      : null,
    getItem(
      'Библиотека',
      ROUT_PAGE_NAME.ALL_BOOKS,
      React.createElement(ReadOutlined),
      onClickMenuItem,
    ),
    getItem(
      'Мои книги',
      ROUT_PAGE_NAME.ALL_ACTIVE_BOOKS,
      React.createElement(BookOutlined),
      onClickMenuItem,
    ),
    getItem(
      'Читатели',
      ROUT_PAGE_NAME.ALL_USERS,
      React.createElement(TeamOutlined),
      onClickMenuItem,
    ),
    currentUser
      ? getItem(
          'Настройки',
          ROUT_PAGE_NAME.USER_SETTINGS,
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

      <div className={styles.profileText}>
        <p className={styles.profileName} title={currentUser?.userName}>
          {currentUser?.userName ?? 'Гость'}
        </p>
        <p className={styles.profileMeta}>
          {currentUser ? 'Ваши книги, заметки и статистика' : 'Войдите, чтобы сохранить прогресс'}
        </p>
      </div>
    </>
  );

  return (
    <div className={styles.nav}>
      {currentUser ? (
        <Link
          to={ROUT_PAGE_NAME.USER_PROFILE}
          className={`${styles.profileCard} ${styles.profileLink}`}
          aria-label={`${'Открыть профиль'}: ${currentUser.userName}`}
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
        selectedKeys={[
          [ROUT_PAGE_NAME.BOOK_INFO, ROUT_PAGE_NAME.REQUEST_BOOK].includes(location.pathname)
            ? ROUT_PAGE_NAME.ALL_BOOKS
            : location.pathname,
        ]}
        items={items}
        className={styles.menu}
      />
      <a
        className={styles.telegram}
        href="https://t.me/book_activity"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Канал Book Activity в Telegram"
        title="Канал Book Activity в Telegram"
        onClick={onNavigate}
      >
        <img src={telegramIcon} width={26} height={26} alt="" />
      </a>
    </div>
  );
};

export default Navbar;
