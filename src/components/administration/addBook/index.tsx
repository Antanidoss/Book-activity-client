import { translate, useLanguage } from 'app/language';
import { Button, Col, Form, Input, Row, Space, Typography, message } from 'antd';
import TextArea from 'antd/es/input/TextArea';
import React from 'react';
import type { UploadChangeParam, UploadFile } from 'antd/es/upload';
import { DebounceSelect, PropsType as SelectProps } from 'commonComponents/DebounceSelect';
import type { DefaultOptionType } from 'antd/es/select';
import { UploadImage } from 'commonComponents';
import { bookApi } from 'api';
import AddCategory from '../addCategory';
import { GetBookInfoItem } from 'query';
import { useLazyQuery } from '@apollo/client';
import {
  GET_AUTHORS_BY_NAME,
  GET_CATEGORIES_BY_TITLE,
  GetAuthorsByName,
  GetAuthorsByNameItem,
  GetCategoriesByTitle,
  GetCategoriesByTitleItem,
} from 'query';

const { Paragraph, Title } = Typography;

const AddBook: React.FC<{ book?: GetBookInfoItem; onSaved?: () => void }> = ({ book, onSaved }) => {
  useLanguage();
  const saving = React.useRef(false);
  const [loading, setLoading] = React.useState(false);
  const [form] = Form.useForm();
  const [getAuthorsByName] = useLazyQuery<GetAuthorsByName>(GET_AUTHORS_BY_NAME);
  const [getCategoriesByTitle] = useLazyQuery<GetCategoriesByTitle>(GET_CATEGORIES_BY_TITLE, {
    fetchPolicy: 'network-only',
  });

  const getAuthors = (authorName: string) => {
    return getAuthorsByName({
      variables: {
        take: 4,
        name: authorName,
      },
    }).then((res) => {
      if (res.error || !res.data?.authors?.items)
        throw res.error ?? new Error('Could not load authors');

      return res.data.authors.items;
    });
  };

  const getCategories = (categoryTitle: string) => {
    return getCategoriesByTitle({
      variables: {
        take: 4,
        title: categoryTitle,
      },
    }).then((res) => {
      if (res.error || !res.data?.categories?.items)
        throw res.error ?? new Error('Could not load categories');

      return res.data.categories.items;
    });
  };

  type AddBookModelType = {
    title: string;
    description: string;
    isbn?: string;
    image: UploadChangeParam<UploadFile>;
    authors: Array<DefaultOptionType>;
    categories: Array<DefaultOptionType>;
  };

  const handleSubmit = async (model: AddBookModelType) => {
    if (saving.current) return;
    saving.current = true;
    setLoading(true);
    try {
      const authorIds = model.authors.map((o) => o.value as string);
      const categoryIds = model.categories.map((o) => o.value as string);
      if (book) {
        const file = model.image?.file?.originFileObj;
        let image: string | undefined;
        if (file) {
          const data = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(file);
          });
          image = data.split(',')[1];
        }

        await bookApi.updateBook({
          bookId: book.id,
          title: model.title,
          description: model.description,
          isbn: model.isbn ?? '',
          authorIds,
          categoryIds: categoryIds.length ? categoryIds : undefined,
          image,
        });
      } else {
        await bookApi.addBook({
          ...model,
          authorIds,
          categoryIds,
          image: model.image.file.originFileObj as Blob,
        });
      }

      message.success(translate(book ? 'Book updated' : 'Book added'));
      onSaved?.();
    } catch {
      message.error(translate('Could not save book. Try again'));
    } finally {
      saving.current = false;
      setLoading(false);
    }
  };

  const selectAuthrosProps: SelectProps<GetAuthorsByNameItem> = {
    fetchOptions: getAuthors,
    debounceTimeout: 800,
    rules: [{ required: true, message: translate('Please select authors!') }],
    fieldName: 'authors',
    fieldLabel: translate('Authors'),
    transformToOptions(items) {
      return items.map((a) => {
        return {
          value: a.id,
          label: `${a.firstName} ${a.surname}`,
        };
      });
    },
  };

  const selectCategoryProps: SelectProps<GetCategoriesByTitleItem> = {
    fetchOptions: getCategories,
    debounceTimeout: 800,
    rules: [
      {
        required: !book || book.bookCategories.length > 0,
        message: translate('Please select categories!'),
      },
    ],
    fieldName: 'categories',
    fieldLabel: translate('Categories'),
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
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <div>
        <Title level={3} style={{ marginTop: 0, marginBottom: 8 }}>
          {translate(book ? 'Edit book' : 'Add book')}
        </Title>
        <Paragraph style={{ marginBottom: 0 }}>
          {translate('Add a new book with authors, categories, cover image, and description.')}
        </Paragraph>
      </div>

      <Form
        name={book ? 'edit-book' : 'add-book'}
        form={form}
        onFinish={handleSubmit}
        layout="vertical"
        initialValues={
          book
            ? {
                title: book.title,
                description: book.description,
                isbn: book.isbn ?? '',
                authors: book.bookAuthors.map(({ author }) => ({
                  value: author.id,
                  label: author.firstName + ' ' + author.surname,
                })),
                categories: book.bookCategories.map(({ category }) => ({
                  value: category.id,
                  label: category.title,
                })),
              }
            : undefined
        }
      >
        <Form.Item label="ISBN" name="isbn" extra={translate('Optional; ISBN-10 or ISBN-13')}>
          <Input maxLength={17} />
        </Form.Item>
        <Row gutter={[24, 24]}>
          <Col xs={24} lg={10}>
            <Form.Item
              label={translate('Title')}
              name="title"
              rules={[{ required: true, message: translate('Please input title!') }]}
            >
              <Input size="large" />
            </Form.Item>
          </Col>
          <Col xs={24} lg={14}>
            <Form.Item
              label={translate('Description')}
              name="description"
              rules={[{ required: true, message: translate('Please input description!') }]}
            >
              <TextArea rows={5} />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={[24, 24]}>
          <Col xs={24} lg={10}>
            <DebounceSelect {...selectAuthrosProps} />
          </Col>
          <Col xs={24} lg={10}>
            <DebounceSelect {...selectCategoryProps} />
          </Col>
        </Row>
        <Row gutter={[24, 24]} align="bottom">
          <Col xs={24} md={10}>
            <UploadImage
              fieldLabel={translate('Image')}
              fieldName="image"
              rules={book ? [] : [{ required: true, message: translate('Please upload image!') }]}
              uploadListType="picture-card"
            />
          </Col>
          <Col xs={24} md={8}>
            <Button
              key="submit"
              type="primary"
              htmlType="submit"
              size="large"
              shape="round"
              loading={loading}
            >
              {translate(book ? 'Save changes' : 'Add book')}
            </Button>
          </Col>
        </Row>
      </Form>
      <details>
        <summary>{translate('Add category')}</summary>
        <p>{translate('Create a category if you cannot find a suitable one.')}</p>
        <AddCategory
          onAdded={(category) => {
            const selected = form.getFieldValue('categories') ?? [];
            if (!selected.some((item: DefaultOptionType) => item.value === category.id))
              form.setFieldValue('categories', [
                ...selected,
                { value: category.id, label: category.title },
              ]);
          }}
        />
      </details>
    </Space>
  );
};

export default AddBook;
