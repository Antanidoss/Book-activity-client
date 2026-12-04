import { translate, useLanguage } from 'app/language';
import React, { ReactNode, useEffect, useRef, useState } from 'react';
import { Button, Form, Modal, Row, Typography, UploadFile, message } from 'antd';
import TextArea from 'antd/es/input/TextArea';
import type { UploadChangeParam } from 'antd/es/upload';
import { bookNoteApi, ocrApi } from 'api';
import { UploadImage } from 'commonComponents';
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
  const ocrVersion = useRef(0);
  useEffect(() => () => { ocrVersion.current++; }, []);

  const showModal = () => {
    setSavedLocation(location);
    if (initialText !== undefined && !form.getFieldValue('note')) form.setFieldValue('note', initialText);
    setIsModalVisible(true);
  };

  const handleCancel = () => {
    ocrVersion.current++;
    setIsModalVisible(false);
  };

  type AddBookNoteType = {
    note: string;
  };

  const handleSubmit = (addBookNote: AddBookNoteType) => {
    ocrVersion.current++;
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

  const onSelectImage = (fileInfo: UploadChangeParam<UploadFile>) => {
    const version = ++ocrVersion.current;
    ocrApi.getTextOnImage(fileInfo).then((d) => {
      if (d.success && version === ocrVersion.current) {
        form.setFieldValue('note', d.result);
      }
    }).catch(() => { /* The API interceptor reports the failure; keep the draft. */ });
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
            {publicQuote ? translate("This quote will be visible to other users.") : translate("Capture a quick note or extract text from an uploaded image using OCR.")}
          </Paragraph>
          {!savedLocation && <Row>
            <UploadImage
              showUploadImage={false}
              fieldName={ADD_BOOK_NOTE_FIELD_NAMES.IMAGE}
              onChange={onSelectImage}
            />
          </Row>}
          <Form.Item label={publicQuote ? translate("Quote") : translate("Note")} name={ADD_BOOK_NOTE_FIELD_NAMES.NOTE}>
            <TextArea
              readOnly={!!savedLocation}
              onChange={() => { ocrVersion.current++; }}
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
