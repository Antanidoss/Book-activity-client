import { translate, useLanguage } from 'app/language';
import React, { ReactNode, useState } from 'react';
import { Button, Form, Modal, Typography, message } from 'antd';
import TextArea from 'antd/es/input/TextArea';
import { bookNoteApi } from 'api';
import { ADD_BOOK_NOTE_FIELD_NAMES } from './constants';

const { Paragraph } = Typography;

const AddBookNote: React.FC<{ activeBookId: string; trigger: ReactNode; publicQuote?: boolean; initialText?: string; location?: { quoteFileVersion: string; quoteLocation: string } }> = ({
  activeBookId,
  trigger,
  publicQuote = false,
  initialText,
  location,
}) => {
  useLanguage();
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [form] = Form.useForm();
  const [addNoteButtonLoading, setAddNoteButtonLoading] = useState(false);
  const [savedLocation, setSavedLocation] = useState(location);
  const [selectedQuote, setSelectedQuote] = useState(false);

  const showModal = () => {
    setSavedLocation(location);
    setSelectedQuote(publicQuote && initialText !== undefined);
    if (initialText !== undefined) form.setFieldValue('note', initialText);
    setIsModalVisible(true);
  };

  const handleCancel = () => {
    setIsModalVisible(false);
  };

  type AddBookNoteType = {
    note: string;
  };

  const handleSubmit = (addBookNote: AddBookNoteType) => {
    setAddNoteButtonLoading(true);

    bookNoteApi
      .addBookNote(activeBookId, addBookNote.note, publicQuote, savedLocation)
      .then((isSuccess) => {
        if (isSuccess.status >= 200 && isSuccess.status < 300 && isSuccess.data?.success !== false) {
          setIsModalVisible(false);
          form.resetFields();
          message.success(translate(publicQuote ? 'Quote published' : 'Book note has been successfully added'), 6);
        } else {
          message.error(translate("Failed to add note. Try again"), 6);
        }
      }).catch(() => message.error(translate("Failed to add note. Try again"), 6))
      .finally(() => setAddNoteButtonLoading(false));
  };

  return (
    <>
      <span onClick={showModal}>{trigger}</span>

      <Modal
        title={publicQuote ? translate("Publish a quote") : translate("Add book note")}
        open={isModalVisible}
        onCancel={handleCancel}
        footer={[
          <Button
            key="submit"
            type="primary"
            htmlType="submit"
            loading={addNoteButtonLoading}
            onClick={() => {
              form.validateFields().then((value) => {
                handleSubmit(value);
              });
            }}
          >
            {publicQuote ? translate("Publish") : translate("Submit")}
          </Button>,
          <Button key="back" onClick={handleCancel}>{translate("Cancel")}
          </Button>,
        ]}
      >
        <Form
          id="addBookNoteForm"
          form={form}
        >
          <Paragraph>
            {publicQuote ? translate("This quote will be visible to other users.") : translate("Add book note")}
          </Paragraph>
          <Form.Item label={publicQuote ? translate("Quote") : translate("Note")} name={ADD_BOOK_NOTE_FIELD_NAMES.NOTE}>
            <TextArea
              readOnly={selectedQuote}
              style={{
                maxHeight: '700px',
              }}
              autoSize
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  );
};

export default AddBookNote;
