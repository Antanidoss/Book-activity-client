import { Button } from 'antd';
import { SendOutlined } from '@ant-design/icons';
import { getTelegram, shareUrl, type SharedItem } from '../../telegram';

const labels = {
  book: 'Поделиться книгой в Telegram',
  profile: 'Поделиться профилем в Telegram',
  post: 'Поделиться постом в Telegram',
};

export function TelegramShare({ kind, id }: { kind: SharedItem; id: string }) {
  const url = shareUrl(kind, id);

  return (
    <Button
      type="text"
      icon={<SendOutlined />}
      title={labels[kind]}
      aria-label={labels[kind]}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => {
        const app = getTelegram();
        if (app?.openTelegramLink) {
          event.preventDefault();
          app.openTelegramLink(url);
        }
      }}
    />
  );
}
