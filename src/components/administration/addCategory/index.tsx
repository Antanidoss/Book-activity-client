import { translate, useLanguage } from 'app/language';
import { Button, Form, Input, message } from 'antd';
import React from 'react';
import { bookApi } from 'api';

const AddCategory: React.FC<{ onAdded?: (category: { id: string; title: string }) => void }> = ({
  onAdded,
}) => {
  useLanguage();
  const [form] = Form.useForm();
  const formName = React.useId();
  const [loading, setLoading] = React.useState(false);

  return (
    <Form
      name={formName}
      form={form}
      layout="vertical"
      onFinish={async ({ title }) => {
        setLoading(true);
        try {
          const category = await bookApi.addCategory(title.trim());
          onAdded?.(category);
          if (form.getFieldValue('title') === title) form.resetFields();
          message.success(translate('Category added or already exists'));
        } catch {
          message.error(translate('Could not add category'));
        } finally {
          setLoading(false);
        }
      }}
    >
      <Form.Item
        label={translate('New category')}
        name="title"
        rules={[
          {
            required: true,
            whitespace: true,
            max: 100,
            message: translate('Enter a category of up to 100 characters'),
          },
        ]}
      >
        <Input />
      </Form.Item>
      <Button htmlType="submit" loading={loading}>
        {translate('Add category')}
      </Button>
    </Form>
  );
};

export default AddCategory;
