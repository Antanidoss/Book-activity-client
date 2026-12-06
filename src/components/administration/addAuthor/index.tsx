import { translate, useLanguage } from 'app/language';
import { Button, Form, Input, Space, Typography, message } from 'antd';
import React from 'react';
import { authorApi } from 'api';

const { Paragraph, Title } = Typography;

const AddAuthor: React.FC = () => {
  useLanguage();
  const saving = React.useRef(false);
  const [loading, setLoading] = React.useState(false);
  type AddAuthorType = {
    firstName: string;
    surname: string;
  };

  const handleSubmit = async (addAuthorType: AddAuthorType) => {
    if (saving.current) return;
    saving.current = true;
    setLoading(true);
    try {
      const response = await authorApi.addAuthor(addAuthorType.firstName, addAuthorType.surname);
      if (response.success) message.success(translate('Author added'));
      else message.error(translate('Failed to add author. Try again.'));
    } catch {
      message.error(translate('Failed to add author. Try again.'));
    } finally {
      saving.current = false;
      setLoading(false);
    }
  };

  return (
    <Space direction="vertical" size={20} style={{ width: '100%' }}>
      <div>
        <Title level={3} style={{ marginTop: 0, marginBottom: 8 }}>
          {translate('Add author')}
        </Title>
        <Paragraph style={{ marginBottom: 0 }}>
          {translate(
            'Create new author entries so they can be attached to books in the catalogue.',
          )}
        </Paragraph>
      </div>

      <Form onFinish={handleSubmit} layout="vertical" style={{ maxWidth: 520 }}>
        <Form.Item
          label={translate('First name')}
          name="firstName"
          rules={[{ required: true, message: translate('Please input first name!') }]}
        >
          <Input size="large" />
        </Form.Item>
        <Form.Item
          label={translate('Surname')}
          name="surname"
          rules={[{ required: true, message: translate('Please input surname!') }]}
        >
          <Input size="large" />
        </Form.Item>
        <Button
          key="submit"
          type="primary"
          htmlType="submit"
          size="large"
          shape="round"
          loading={loading}
        >
          {translate('Submit')}
        </Button>
      </Form>
    </Space>
  );
};

export default AddAuthor;
