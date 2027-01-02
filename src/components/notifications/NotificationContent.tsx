import { useState } from 'react';
import { useQuery } from '@apollo/client';
import { Avatar } from 'antd';
import {
  CommentOutlined,
  HeartFilled,
  ReadOutlined,
  UserAddOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Link } from 'react-router-dom';
import { formatNotification, translate } from 'app/language';
import { GET_NOTIFICATION_AVATAR } from 'query';
import styles from './notifications.module.css';

const icons = {
  follow: <UserAddOutlined />,
  comment: <CommentOutlined />,
  like: <HeartFilled />,
  book: <ReadOutlined />,
  other: null,
};

type Props = {
  description: string;
  senderId?: string;
  src?: string;
  onOpen: () => void;
};

function ProfileAvatar({ userId, children }: { userId: string; children: React.ReactNode }) {
  const { data } = useQuery<{ userById: { avatarDataBase64: string | null } | null }>(
    GET_NOTIFICATION_AVATAR,
    {
      variables: { userId },
      fetchPolicy: 'no-cache',
      context: { silent: true },
    },
  );
  const image = data?.userById?.avatarDataBase64;

  return (
    <Avatar
      className={styles.avatar}
      size={42}
      src={image ? 'data:image/png;base64,' + image : undefined}
    >
      {children}
    </Avatar>
  );
}

export function NotificationContent({ description, senderId, src, onOpen }: Props) {
  const [failed, setFailed] = useState(false);
  const { name, action, text, kind, href } = formatNotification(description);
  const profile = senderId ? '/profile?userId=' + encodeURIComponent(senderId) : undefined;
  const initials = name
    ?.trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join('')
    .toUpperCase();
  const fallback = initials || icons[kind] || <UserOutlined />;
  const avatar = (
    <span className={styles.portrait}>
      {failed && senderId && !src?.startsWith('data:') ? (
        <ProfileAvatar userId={senderId}>{fallback}</ProfileAvatar>
      ) : (
        <Avatar
          className={styles.avatar}
          size={42}
          crossOrigin="use-credentials"
          src={src}
          onError={() => {
            setFailed(true);

            return true;
          }}
        >
          {fallback}
        </Avatar>
      )}
      {name && icons[kind] && (
        <span className={`${styles.event} ${styles[kind]}`} aria-hidden>
          {icons[kind]}
        </span>
      )}
    </span>
  );
  const content = (
    <>
      {name && <strong>{name}</strong>}
      <span>{action}</span>
      {text && <span className={styles.excerpt}>{text}</span>}
    </>
  );

  if (profile && !href) {
    return (
      <Link className={styles.reader} to={profile} onClick={onOpen}>
        <span aria-hidden>{avatar}</span>
        <span className={styles.copy}>{content}</span>
      </Link>
    );
  }

  return (
    <>
      {profile ? (
        <Link
          to={profile}
          aria-label={`${translate('Profile')} ${name ?? ''}`.trim()}
          onClick={onOpen}
        >
          {avatar}
        </Link>
      ) : (
        avatar
      )}
      {href ? (
        <Link className={styles.copy} to={href} onClick={onOpen}>
          {content}
        </Link>
      ) : (
        <span className={styles.copy}>{content}</span>
      )}
    </>
  );
}
