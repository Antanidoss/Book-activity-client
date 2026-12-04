import { translate, useLanguage } from 'app/language';
import { Button, Form, Input, Space, message } from 'antd';
import { EditOutlined } from '@ant-design/icons';
import { useState } from 'react';
import { isBadStatusCode, userApi } from 'api';
import { setCurrentUser, userSelectors, useAppDispatch, useAppSelector } from 'store';

const EditProfile: React.FC<{
  field: 'userName' | 'description';
  userName: string;
  description?: string;
  onEditProfile: (userName: string, description: string) => void;
  disabled: boolean;
  onEditing: (editing: boolean) => void;
}> = ({ field, userName, description, onEditProfile, disabled, onEditing }) => {
  useLanguage();
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form] = Form.useForm();
  const currentUser = useAppSelector(userSelectors.curUser);
  const dispatch = useAppDispatch();
  const label = translate(field === 'userName' ? 'Edit name' : 'Edit about me');

  const save = async (values: { value: string }) => {
    const name = field === 'userName' ? values.value : userName;
    const bio = field === 'description' ? values.value ?? '' : description ?? '';
    setLoading(true);
    try {
      const res = await userApi.updateUser(name, bio);
      if (isBadStatusCode(res.status)) throw new Error();
      onEditProfile(name, bio);
      if (currentUser) dispatch(setCurrentUser({ ...currentUser, userName: name }));
      setEditing(false);
      onEditing(false);
      message.success(translate('Profile changes have been saved successfully'), 6);
    } catch {
      message.error(translate('The profile could not be changed'), 6);
    } finally {
      setLoading(false);
    }
  };

  if (!editing) return <Button type="text" icon={<EditOutlined />} aria-label={label} disabled={disabled} onClick={() => {
    form.setFieldsValue({ value: field === 'userName' ? userName : description ?? '' });
    setEditing(true);
    onEditing(true);
  }} />;

  return <Form form={form} onFinish={save} layout="vertical" style={{ textAlign: 'left', ...(field === 'description' && { width: '100%' }) }}>
    <Form.Item label={field === 'userName' ? translate('Name') : translate('About me')} name="value"
      rules={field === 'userName' ? [{ required: true, whitespace: true, message: translate('Please input your name!') }] : []}>
      {field === 'userName' ? <Input /> : <Input.TextArea maxLength={100} rows={4} />}
    </Form.Item>
    <Space><Button type="primary" htmlType="submit" loading={loading}>{translate('Save')}</Button>
      <Button disabled={loading} onClick={() => { setEditing(false); onEditing(false); }}>{translate('Cancel')}</Button></Space>
  </Form>;
};

export default EditProfile;
