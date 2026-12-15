import { translate } from 'app/language';
import { Badge, Button, Col, Form, Input, Row, Select, Space, Typography } from 'antd';
import React, { useState } from 'react';
import { FilterOutlined } from '@ant-design/icons';
import {
  clearActiveBookFilter,
  updateActiveBookFilter,
  activeBookSelectors,
  useAppDispatch,
  useAppSelector,
} from 'store';
import { ActiveBookFilterType, isActiveBookDefaultFilter, SortBy } from 'common';
import { CustomDrawer } from 'commonComponents';
import { ACTIVE_BOOK_FILTER_FIELD_NAMES } from './constants';

const { Search } = Input;
const { Paragraph, Title } = Typography;

const ActiveBookFilter: React.FC = () => {
  const dispatch = useAppDispatch();
  const activeBookFilter = useAppSelector(activeBookSelectors.filter);
  const [open, setOpen] = useState(false);

  const showDrawer = () => {
    setOpen(true);
  };

  const onClose = () => {
    setOpen(false);
  };

  const onFinish = (activeBookFilterModel: ActiveBookFilterType) => {
    dispatch(updateActiveBookFilter({ ...activeBookFilterModel, withFullRead: true }));
    onClose();
  };

  const onClearFilter = () => {
    dispatch(clearActiveBookFilter());
    onClose();
  };

  const sortByOptions = [
    {
      value: SortBy.CreateDateDescending,
      label: translate('Creation time descending'),
    },
    {
      value: SortBy.CreateDate,
      label: translate('By ascending time of creation'),
    },
    {
      value: SortBy.UpdateDateDescending,
      label: translate('Descending update time'),
    },
  ];

  return (
    <>
      <Badge dot={!isActiveBookDefaultFilter(activeBookFilter)}>
        <Button
          onClick={showDrawer}
          shape="round"
          type="primary"
          size="large"
          icon={<FilterOutlined />}
        >
          {translate('Filter active books')}
        </Button>
      </Badge>

      <CustomDrawer
        open={open}
        direction="right"
        onClose={onClose}
        size={600}
        title={translate('Active book filters')}
      >
        <Form
          onFinish={onFinish}
          initialValues={{
            [ACTIVE_BOOK_FILTER_FIELD_NAMES.BOOK_TITLE]: activeBookFilter.bookTitle,
            [ACTIVE_BOOK_FILTER_FIELD_NAMES.SORT_BY]: activeBookFilter.sortBy,
            [ACTIVE_BOOK_FILTER_FIELD_NAMES.WITH_FULL_READ]: activeBookFilter.withFullRead,
          }}
        >
          <Space direction="vertical" size={20} style={{ width: '100%' }}>
            <div>
              <Title level={3} style={{ marginTop: 0 }}>
                {translate('Focus your current reads')}
              </Title>
              <Paragraph>{translate('Sort and filter your books by title.')}</Paragraph>
            </div>

            <Form.Item
              label={translate('Book title')}
              name={ACTIVE_BOOK_FILTER_FIELD_NAMES.BOOK_TITLE}
              style={{ marginBottom: 0 }}
            >
              <Search placeholder={translate('Input book title')} />
            </Form.Item>

            <Form.Item
              label={translate('Sort by')}
              name={ACTIVE_BOOK_FILTER_FIELD_NAMES.SORT_BY}
              style={{ marginBottom: 0 }}
            >
              <Select
                options={sortByOptions}
                getPopupContainer={(trigger) => trigger.parentElement!}
              />
            </Form.Item>

            <Row gutter={12}>
              <Col xs={12}>
                <Button type="primary" htmlType="submit" shape="round" block size="large">
                  {translate('Search')}
                </Button>
              </Col>
              <Col xs={12}>
                <Button
                  type="default"
                  shape="round"
                  htmlType="button"
                  onClick={onClearFilter}
                  block
                  size="large"
                >
                  {translate('Clear')}
                </Button>
              </Col>
            </Row>
          </Space>
        </Form>
      </CustomDrawer>
    </>
  );
};

export default ActiveBookFilter;
