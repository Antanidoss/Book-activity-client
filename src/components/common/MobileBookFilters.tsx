import { FilterOutlined } from '@ant-design/icons';
import { Badge, Button, Drawer } from 'antd';
import { translate } from 'app/language';
import { ReactNode, useState } from 'react';
import styles from './BookFilters.module.css';

type Props<T> = {
  title: string;
  iconOnly?: boolean;
  active: boolean;
  value: T;
  onApply: (value: T) => void;
  onReset: () => void;
  children: (value: T, update: (patch: Partial<T>) => void) => ReactNode;
};

export default function MobileBookFilters<T extends object>({
  title,
  iconOnly,
  active,
  value,
  onApply,
  onReset,
  children,
}: Props<T>) {
  const [draft, setDraft] = useState<T>();

  return (
    <>
      <Badge dot={active}>
        <Button
          size="large"
          icon={<FilterOutlined />}
          aria-label={title}
          title={title}
          aria-haspopup="dialog"
          onClick={() => setDraft(value)}
        >
          {!iconOnly && title}
        </Button>
      </Badge>
      <Drawer
        title={title}
        placement="bottom"
        height="auto"
        styles={{
          content: { borderRadius: '20px 20px 0 0', maxHeight: '90dvh' },
          body: { padding: '16px 20px' },
          footer: { padding: '12px 16px max(12px, env(safe-area-inset-bottom))' },
        }}
        open={!!draft}
        onClose={() => setDraft(undefined)}
        destroyOnHidden
        footer={
          <div className={styles.actions}>
            <Button
              size="large"
              onClick={() => {
                onReset();
                setDraft(undefined);
              }}
            >
              {translate('Reset')}
            </Button>
            <Button
              size="large"
              type="primary"
              onClick={() => {
                if (draft) onApply(draft);
                setDraft(undefined);
              }}
            >
              {translate('Show books')}
            </Button>
          </div>
        }
      >
        <div className={styles.fields}>
          {children(draft ?? value, (patch) =>
            setDraft((current) => current && { ...current, ...patch }),
          )}
        </div>
      </Drawer>
    </>
  );
}
