import { translate } from 'app/language';
import { Button, Form, Modal, Typography, message } from 'antd';
import ReviewRating from '../ReviewRating';
import TextArea from 'antd/es/input/TextArea';
import React, { ReactNode, useRef, useState } from 'react';
import { useLoginRedirect } from 'app/useLoginRedirect';
import { bookOpinionApi, isBadStatusCode } from 'api';
import { userSelectors, useAppSelector } from 'store';

const { Paragraph } = Typography;

type Props = {
  bookId: string;
  trigger?: ReactNode;
  onClose?: () => void;
  onAddBookOpinion?: (grade: number, description: string) => void;
};

const AddBookOpinion: React.FC<Props> = ({ bookId, trigger, onClose, onAddBookOpinion }) => {
  const [isModalVisible, setIsModalVisible] = useState(!!onClose);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const dialogVersion = useRef(0);
  const draftVersion = useRef(0);
  const redirectToLogin = useLoginRedirect();
  const isAuthenticated = useAppSelector(userSelectors.isAuthenticated);

  type AddOpinionType = {
    grade?: number;
    description?: string;
  };

  const handleSubmit = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    const version = dialogVersion.current;
    const draft = draftVersion.current;
    setSaving(true);
    try {
      let addOpinion: AddOpinionType;
      try {
        addOpinion = await form.validateFields();
      } catch {
        return;
      }

      if (version !== dialogVersion.current) return;
      const { grade = 0, description = '' } = addOpinion;
      const res = await bookOpinionApi.update(bookId, grade, description);
      if (version !== dialogVersion.current) return;
      if (!isBadStatusCode(res.status) && res.data?.success !== false) {
        message.success(translate('The review was added successfully'));
        if (draft === draftVersion.current) {
          onAddBookOpinion?.(grade, description);
          setIsModalVisible(false);
          onClose?.();
          form.resetFields();
        }
      } else {
        message.error(translate("Couldn't add a review, try again"));
      }
    } catch {
      if (version === dialogVersion.current)
        message.error(translate("Couldn't add a review, try again"));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleCancel = () => {
    dialogVersion.current++;
    setIsModalVisible(false);
    onClose?.();
  };

  const showModal = () => {
    if (!isAuthenticated) {
      redirectToLogin();

      return;
    }

    setIsModalVisible(true);
  };

  return (
    <>
      {trigger && <span onClick={showModal}>{trigger}</span>}

      <Modal
        title={translate('Add book opinion')}
        open={isModalVisible}
        onCancel={handleCancel}
        footer={[
          <Button
            key="submit"
            type="primary"
            htmlType="submit"
            loading={saving}
            onClick={() => {
              void handleSubmit();
            }}
          >
            {translate('Submit')}
          </Button>,
          <Button key="back" onClick={handleCancel}>
            {translate('Cancel')}
          </Button>,
        ]}
      >
        <Form
          id="addBookOpinionForm"
          form={form}
          onValuesChange={() => {
            draftVersion.current++;
          }}
        >
          <Paragraph>{translate('You can rate the book without writing a review.')}</Paragraph>
          <Form.Item name="description">
            <TextArea
              placeholder={translate('Description')}
              maxLength={1000}
              rows={10}
              autoSize
              style={{ maxHeight: '700px' }}
            />
          </Form.Item>
          <Form.Item
            label={translate('Grade')}
            name="grade"
            dependencies={['description']}
            rules={[
              ({ getFieldValue }) => ({
                required: !getFieldValue('description')?.trim(),
                message: translate('Rate the book or write a review.'),
              }),
            ]}
          >
            <ReviewRating />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};

export default AddBookOpinion;
