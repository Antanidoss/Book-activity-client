import { Button, Form, Input, message } from 'antd';
import React from 'react';
import { bookApi } from 'api';

const AddCategory: React.FC<{ onAdded?: (category: { id: string; title: string }) => void }> = ({ onAdded }) => {
  const [form] = Form.useForm();
  const [loading, setLoading] = React.useState(false);
  return <Form form={form} layout="vertical" onFinish={async ({ title }) => {
    setLoading(true);
    try {
      const category = await bookApi.addCategory(title.trim());
      onAdded?.(category);
      form.resetFields();
      message.success('Category added or already exists');
    } catch { message.error('Could not add category'); }
    finally { setLoading(false); }
  }}>
    <Form.Item label="New category" name="title" rules={[{ required: true, whitespace: true, max: 100, message: 'Enter a category of up to 100 characters' }]}>
      <Input />
    </Form.Item>
    <Button htmlType="submit" loading={loading}>Add category</Button>
  </Form>;
};
export default AddCategory;
