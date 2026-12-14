import { translate } from 'app/language';
import React, { useState } from 'react';
import { FilterOutlined } from '@ant-design/icons';
import { Badge, Button, Col, Form, Row, Select, Slider, Space, Typography } from 'antd';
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

    if (categories.error || !categories.data?.categories?.items)
      throw categories.error ?? new Error('Could not load categories');

    return categories.data.categories.items;
  };

  const showDrawer = () => {
    setOpen(true);
  };

  const onClose = () => {
    setOpen(false);
  };

  const onFinish = ({
    ratingRange: [averageRatingFrom, averageRatingTo],
    ...fields
  }: Pick<BookFilterType, 'author' | 'categories'> & { ratingRange: [number, number] }) => {
    dispatch(
      updateBookFilter({
        ...bookFilter,
        ...fields,
        averageRatingFrom,
        averageRatingTo,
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
            [BOOK_FILTER_FIELD_NAMES.RATING_RANGE]: [
              bookFilter.averageRatingFrom,
              bookFilter.averageRatingTo,
            ],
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

            <Form.Item label={translate('Rating')} name={BOOK_FILTER_FIELD_NAMES.RATING_RANGE}>
              <Slider
                range
                min={0}
                max={5}
                marks={{ 0: '0', 1: '1', 2: '2', 3: '3', 4: '4', 5: '5' }}
                ariaLabelForHandle={[translate('Minimum rating'), translate('Maximum rating')]}
              />
            </Form.Item>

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
