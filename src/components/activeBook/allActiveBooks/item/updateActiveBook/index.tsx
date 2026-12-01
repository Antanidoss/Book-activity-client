import { Button, Form, InputNumber, message, Modal } from 'antd';
import React, { memo, ReactNode, useState } from 'react';
import { GetActiveBooksItem } from 'query';
import { isBadStatusCode, activeBookApi } from 'api';
import { UPDATE_ACTIVE_BOOK_FIELD_NAMES } from './constants';

type Props = {
  activeBook: GetActiveBooksItem;
  onUpdate: (numberPagesRead: number) => void;
  trigger: ReactNode;
};

type UpdateActiveBookType = {
  numberPagesRead: number;
};

const UpdateActiveBook: React.FC<Props> = memo((props) => {
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const showModal = () => {
    setIsModalVisible(true);
  };

  const handleSubmit = async (values: UpdateActiveBookType) => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await activeBookApi.updateActiveBook(props.activeBook.id, values.numberPagesRead);
      if (isBadStatusCode(res.status) || res.data?.success === false) {
        message.error('The active book could not be changed', 6);
        return;
      }
      message.success('The active book has been successfully updated', 6);
      props.onUpdate(values.numberPagesRead);
      setIsModalVisible(false);
    } catch {
      message.error('The active book could not be changed', 6);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => setIsModalVisible(false);

  return (
    <>
      <span onClick={showModal}>{props.trigger}</span>

      <Modal
        title="Update reading progress"
        open={isModalVisible}
        onCancel={handleCancel}
        footer={[
          <Button
            key="submit"
            type="primary"
            htmlType="submit"
            loading={saving}
            onClick={() => {
              form.validateFields().then((value) => {
                handleSubmit(value);
              });
            }}
          >
            Submit
          </Button>,
          <Button key="back" onClick={handleCancel}>
            Cancel
          </Button>,
        ]}
      >
        <Form
          id="updateActiveBookForm"
          form={form}
          initialValues={{
            [UPDATE_ACTIVE_BOOK_FIELD_NAMES.NUMBER_PAGES_READ]: props.activeBook.numberPagesRead,
          }}
        >
          <Form.Item
            label="Number of pages read"
            name={UPDATE_ACTIVE_BOOK_FIELD_NAMES.NUMBER_PAGES_READ}
            rules={[
              {
                required: true,
                type: 'number',
                min: props.activeBook.numberPagesRead,
                max: props.activeBook.totalNumberPages,
                message: 'Enter a value between your current progress and the total pages.',
              },
              { type: 'integer', message: 'Enter a whole number.' },
            ]}
          >
            <InputNumber
              min={props.activeBook.numberPagesRead}
              max={props.activeBook.totalNumberPages}
              precision={0}
              addonAfter={'of ' + props.activeBook.totalNumberPages}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
});

export default UpdateActiveBook;
