import { CloseOutlined, UserOutlined } from '@ant-design/icons';
import { Avatar, Button } from 'antd';
import { Link } from 'react-router-dom';
import { translate } from 'app/language';
import { userApi, isBadStatusCode } from 'api';
import { ROUT_PAGE_NAME } from 'common';
import { SubUnsubButton } from 'commonComponents';
import type { GetUsersItem } from 'query';
import styles from './index.module.css';

export type OnFollow = (id: string, followed: boolean) => void;

export function Profile({ reader }: { reader: GetUsersItem }) {
  return (
    <Link className={styles.profile} to={`${ROUT_PAGE_NAME.USER_PROFILE}?userId=${reader.id}`}>
      <Avatar
        size={48}
        src={
          reader.avatarDataBase64 ? `data:image/png;base64,${reader.avatarDataBase64}` : undefined
        }
        icon={<UserOutlined aria-hidden />}
        alt={reader.userName}
      />
      <span>
        <strong>
          {[reader.firstName, reader.lastName].filter(Boolean).join(' ') || reader.userName}
        </strong>
        <small>@{reader.userName}</small>
      </span>
    </Link>
  );
}

export function Follow({ reader, onFollow }: { reader: GetUsersItem; onFollow: OnFollow }) {
  const change = async (follow: boolean) => {
    const response = await (follow
      ? userApi.subscribeToUser(reader.id)
      : userApi.unsubscribeUser(reader.id));
    if (isBadStatusCode(response.status)) return false;
    onFollow(reader.id, follow);

    return true;
  };

  return (
    <SubUnsubButton
      userId={reader.id}
      isSubscription={reader.isSubscribed}
      subscribeToUser={() => change(true)}
      unsubscribeUser={() => change(false)}
    />
  );
}

export function Dismiss({
  reader,
  onDismiss,
}: {
  reader: GetUsersItem;
  onDismiss: (id: string) => void;
}) {
  return (
    <Button
      type="text"
      shape="circle"
      title={translate('Not interested')}
      aria-label={`${translate('Not interested')} · @${reader.userName}`}
      icon={<CloseOutlined />}
      onClick={() => onDismiss(reader.id)}
    />
  );
}

export function LoadError({ retry }: { retry: () => void }) {
  return (
    <div role="alert">
      {translate('Could not load readers.')}{' '}
      <Button onClick={retry}>{translate('Try again')}</Button>
    </div>
  );
}
