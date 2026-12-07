import { translate, useLanguage } from 'app/language';
import React, { useState } from 'react';
import { FilterOutlined } from '@ant-design/icons';
import { Badge, Button, Col, Form, InputNumber, Row, Select, Space, Typography } from 'antd';
import { CustomDrawer } from 'commonComponents';
import { BookFilterType, isBookDefaultFilter } from 'common';
import { DebounceSelect, PropsType as SelectProps } from 'commonComponents/DebounceSelect';
import {
  bookSelectors,
  clearBookFilter,
  updateBookFilter,
  useAppDispatch,
  useAppSelector,
} from 'store';
import { useLazyQuery } from '@apollo/client';
import { GetCategoriesByTitle, GET_CATEGORIES_BY_TITLE, GetCategoriesByTitleItem } from 'query';
import { BOOK_FILTER_FIELD_NAMES } from './constants';

const { Paragraph, Title } = Typography;

const BookFilter: React.FC = () => {
  useLanguage();
  const dispatch = useAppDispatch();
  const bookFilter = useAppSelector(bookSelectors.filter);
  const [open, setOpen] = useState(false);

  const [getCategories] = useLazyQuery<GetCategoriesByTitle>(GET_CATEGORIES_BY_TITLE, {
    fetchPolicy: 'network-only',
  });

  const getBookCategories = async (title: string) => {
    const categories = await getCategories({
      variables: {
        title,
        take: 5,
      },
    });

    return categories.data?.categories.items ?? [];
  };

  const showDrawer = () => {
    setOpen(true);
  };

  const onClose = () => {
    setOpen(false);
  };

  const onFinish = (bookFilterModel: BookFilterType) => {
    dispatch(
      updateBookFilter({
        ...bookFilter,
        ...bookFilterModel,
        averageRatingFrom: bookFilterModel.averageRatingFrom ?? 0,
        averageRatingTo: bookFilterModel.averageRatingTo ?? 5,
      }),
    );
    onClose();
  };

  const onClearFilter = () => {
    dispatch(clearBookFilter());
    onClose();
  };

  const selectCategoryProps: SelectProps<GetCategoriesByTitleItem> = {
    fetchOptions: getBookCategories,
    debounceTimeout: 800,
    fieldName: 'categories',
    placeholder: translate('Input book categories'),
    transformToOptions(items) {
      return items.map((c) => {
        return {
          value: c.id,
          label: c.title,
        };
      });
    },
  };

  return (
    <>
      <Badge dot={!isBookDefaultFilter(bookFilter)}>
        <Button
          onClick={showDrawer}
          shape="round"
          type="primary"
          size="large"
          icon={<FilterOutlined />}
        >
          {translate('Filter books')}
        </Button>
      </Badge>

      <CustomDrawer
        open={open}
        direction="right"
        onClose={onClose}
        size={600}
        title={translate('Book filters')}
      >
        <Form
          onFinish={onFinish}
          initialValues={{
            [BOOK_FILTER_FIELD_NAMES.BOOK_TITLE]: bookFilter.bookTitle,
            [BOOK_FILTER_FIELD_NAMES.AVERAGE_RATING_FROM]: bookFilter.averageRatingFrom,
            [BOOK_FILTER_FIELD_NAMES.AVERAGE_RATING_TO]: bookFilter.averageRatingTo,
            [BOOK_FILTER_FIELD_NAMES.CATEGORIES]: bookFilter.categories,
            author: bookFilter.author,
          }}
        >
          <Space direction="vertical" size={20} style={{ width: '100%' }}>
            <div>
              <Title level={3} style={{ marginTop: 0 }}>
                {translate('Tune the catalogue')}
              </Title>
              <Paragraph>
                {translate(
                  'Search by title, author, category, or rating range to zero in on the books you want.',
                )}
              </Paragraph>
            </div>

            {bookFilter.author && (
              <Form.Item label={translate('Authors')} name="author" style={{ marginBottom: 0 }}>
                <Select labelInValue allowClear options={[bookFilter.author]} />
              </Form.Item>
            )}

            <Form.Item
              label={translate('Categories')}
              name={BOOK_FILTER_FIELD_NAMES.CATEGORIES}
              style={{ marginBottom: 0 }}
            >
              <DebounceSelect {...selectCategoryProps} />
            </Form.Item>

            <div>
              <Title level={5}>{translate('Rating')} (0–5)</Title>
            </div>

            <Row gutter={16}>
              <Col xs={12}>
                <Form.Item
                  label={translate('From')}
                  name={BOOK_FILTER_FIELD_NAMES.AVERAGE_RATING_FROM}
                >
                  <InputNumber min={0} max={5} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col xs={12}>
                <Form.Item
                  label={translate('To')}
                  name={BOOK_FILTER_FIELD_NAMES.AVERAGE_RATING_TO}
                  dependencies={[BOOK_FILTER_FIELD_NAMES.AVERAGE_RATING_FROM]}
                  rules={[
                    ({ getFieldValue }) => ({
                      validator(_, value) {
                        return value == null ||
                          value >= getFieldValue(BOOK_FILTER_FIELD_NAMES.AVERAGE_RATING_FROM)
                          ? Promise.resolve()
                          : Promise.reject(
                              new Error(translate('Maximum rating must be at least the minimum')),
                            );
                      },
                    }),
                  ]}
                >
                  <InputNumber min={0} max={5} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={12}>
              <Col xs={12}>
                <Button type="primary" htmlType="submit" shape="round" block size="large">
                  {translate('Apply')}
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

export default BookFilter;
