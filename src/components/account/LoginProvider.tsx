import { CheckCircleFilled } from '@ant-design/icons';
import { Typography } from 'antd';
import { translate } from 'app/language';

export default function LoginProvider({
  name,
  icon,
  linked,
}: {
  name: string;
  icon: string;
  linked: boolean;
}) {
  return (
    <>
      <img src={icon} alt="" width={32} height={32} />
      <span style={{ flex: 1, textAlign: 'left' }}>
        <span>{name}</span>
        {linked && (
          <span style={{ display: 'block', color: 'var(--muted)', fontSize: 13 }}>
            <Typography.Text type="success">
              <CheckCircleFilled aria-hidden />
            </Typography.Text>{' '}
            <span>{translate('Linked')}</span>
          </span>
        )}
      </span>
    </>
  );
}
