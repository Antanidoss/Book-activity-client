import React, { useId } from 'react';
import { Flex, Switch, Tag, Typography } from 'antd';
import { translate } from 'app/language';

type Props = {
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
};

export function ShelfVisibility(props: Props) {
  const id = useId();

  return (
    <Flex vertical gap={4}>
      <Flex align="center" gap="small">
        <Switch {...props} id={id} aria-describedby={id + '-hint'} size="small" />
        <label htmlFor={id}>{translate('Show shelf on my profile')}</label>
      </Flex>
      <Typography.Text type="secondary" id={id + '-hint'}>
        {translate(
          'When enabled, everyone can see the shelf name and all its books on your profile.',
        )}
      </Typography.Text>
    </Flex>
  );
}

export function ShelfLabel({ name, isPublic }: { name: string; isPublic: boolean }) {
  return (
    <>
      {name} {isPublic && <Tag color="blue">{translate('Public shelf')}</Tag>}
    </>
  );
}
