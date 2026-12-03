import { translate, useLanguage } from 'app/language';
import { Button, Form, Modal, Rate, Typography, message } from 'antd';
import TextArea from 'antd/es/input/TextArea';
import React, { ReactNode, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { bookOpinionApi, isBadStatusCode } from 'api';
import { userSelectors, useAppSelector } from 'store';
import { ROUT_PAGE_NAME } from 'common';

const { Paragraph } = Typography;

type Props = {
  bookId: string;
  trigger: ReactNode;
  onAddBookOpinion?: (grade: number, description: string) => void;
};

const AddBookOpinion: React.FC<Props> = ({ bookId, trigger, onAddBookOpinion }) => {
  useLanguage();
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();
  const isAuthenticated = useAppSelector(userSelectors.isAuthenticated);

  type AddOpinionType = {
    grade: number;
    description: string;
  };

  const handleSubmit = (addOpinion: AddOpinionType) => {
    if (saving) return;
    setSaving(true);
    bookOpinionApi
      .update(bookId, addOpinion.grade, addOpinion.description)
      .then((res) => {
        if (!isBadStatusCode(res.status) && res.data?.success !== false) {
          message.success(translate("The review was added successfully"));
          onAddBookOpinion?.(addOpinion.grade, addOpinion.description);
          setIsModalVisible(false);
          form.resetFields();
        } else {
          message.error(translate("Couldn't add a review, try again"));
        }
      })
      .catch(() => message.error(translate("Couldn't add a review, try again")))
      .finally(() => setSaving(false));
  };

  const handleCancel = () => {
    setIsModalVisible(false);
  };

  const showModal = () => {
    if (!isAuthenticated) {
      navigate(ROUT_PAGE_NAME.USER_LOGIN);
      return;
    }

    setIsModalVisible(true);
  };

  return (
    <>
      <span onClick={showModal}>{trigger}</span>

      <Modal
        title={translate("Add book opinion")}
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
          >{translate("Submit")}
          </Button>,
          <Button key="back" onClick={handleCancel}>{translate("Cancel")}
          </Button>,
        ]}
      >
        <Form id="addBookOpinionForm" form={form}>
          <Paragraph>{translate("Leave a short review so other readers can quickly understand what you thought about the book.")}
          </Paragraph>
          <Form.Item
            name="description"
            rules={[{ required: true, message: translate("Please enter your review.") }]}
          >
            <TextArea placeholder={translate("Description")} rows={10} autoSize style={{ maxHeight: '700px' }} />
          </Form.Item>
          <Form.Item label={translate("Grade")} name="grade">
            <Rate allowHalf />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};

export default AddBookOpinion;
