import { translate, useLanguage } from 'app/language';
import React, { ReactNode, useRef, useState } from 'react';
import { Button, Form, Modal, Typography, message } from 'antd';
import TextArea from 'antd/es/input/TextArea';
import { bookNoteApi } from 'api';
import { ADD_BOOK_NOTE_FIELD_NAMES } from './constants';

const { Paragraph } = Typography;

const AddBookNote: React.FC<{
  activeBookId: string;
  trigger: ReactNode;
  publicQuote?: boolean;
  initialText?: string;
  location?: { quoteFileVersion: string; quoteLocation: string };
}> = ({ activeBookId, trigger, publicQuote = false, initialText, location }) => {
  useLanguage();
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [form] = Form.useForm();
  const [addNoteButtonLoading, setAddNoteButtonLoading] = useState(false);
  const saving = useRef(false);
  const dialogVersion = useRef(0);
  const [savedLocation, setSavedLocation] = useState(location);

  const showModal = () => {
    setSavedLocation(location);
    if (initialText !== undefined) form.setFieldValue('note', initialText);
    setIsModalVisible(true);
  };

  const handleCancel = () => {
    dialogVersion.current++;
    setIsModalVisible(false);
  };

  const handleSubmit = async () => {
    if (saving.current) return;
    saving.current = true;
    const version = dialogVersion.current;
    setAddNoteButtonLoading(true);
    try {
      let value: { note: string };
      try {
        value = await form.validateFields();
      } catch {
        return;
      }

      if (version !== dialogVersion.current) return;
      const result = await bookNoteApi.addBookNote(
        activeBookId,
        value.note,
        publicQuote,
        savedLocation,
      );
      if (version !== dialogVersion.current) return;
      if (result.status >= 200 && result.status < 300 && result.data?.success !== false) {
        if (form.getFieldValue('note') === value.note) {
          setIsModalVisible(false);
          form.resetFields();
        }

        message.success(
          translate(publicQuote ? 'Quote published' : 'Book note has been successfully added'),
          6,
        );
      } else {
        message.error(translate('Failed to add note. Try again'), 6);
      }
    } catch {
      if (version === dialogVersion.current)
        message.error(translate('Failed to add note. Try again'), 6);
    } finally {
      saving.current = false;
      setAddNoteButtonLoading(false);
    }
  };

  return (
    <>
      <span onClick={showModal}>{trigger}</span>

      <Modal
        title={publicQuote ? translate('Publish a quote') : translate('Add book note')}
        open={isModalVisible}
        onCancel={handleCancel}
        footer={[
          <Button
            key="submit"
            type="primary"
            htmlType="submit"
            loading={addNoteButtonLoading}
            onClick={() => void handleSubmit()}
          >
            {publicQuote ? translate('Publish') : translate('Submit')}
          </Button>,
          <Button key="back" onClick={handleCancel}>
            {translate('Cancel')}
          </Button>,
        ]}
      >
        <Form id="addBookNoteForm" form={form}>
          <Paragraph>
            {publicQuote
              ? translate('This quote will be visible to other users.')
              : translate('Add book note')}
          </Paragraph>
          <Form.Item
            label={publicQuote ? translate('Quote') : translate('Note')}
            name={ADD_BOOK_NOTE_FIELD_NAMES.NOTE}
          >
            <TextArea
              readOnly={publicQuote}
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
