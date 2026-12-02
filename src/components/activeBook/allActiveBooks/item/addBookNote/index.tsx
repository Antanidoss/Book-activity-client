import { translate, useLanguage } from 'app/language';
import React, { ReactNode, useEffect, useRef, useState } from 'react';
import { Button, ColorPicker, Form, Modal, Row, Typography, UploadFile, message } from 'antd';
import TextArea from 'antd/es/input/TextArea';
import { Color } from 'antd/es/color-picker';
import type { UploadChangeParam } from 'antd/es/upload';
import { bookNoteApi, ocrApi } from 'api';
import { UploadImage } from 'commonComponents';
import { ADD_BOOK_NOTE_FIELD_NAMES } from './constants';

const { Paragraph } = Typography;

const AddBookNote: React.FC<{ activeBookId: string; trigger: ReactNode; publicQuote?: boolean; initialText?: string }> = ({
  activeBookId,
  trigger,
  publicQuote = false,
  initialText,
}) => {
  useLanguage();
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [selectedColor, setSelectedColor] = useState('#FFFFFF');
  const [selectedTextColor, setSelectedTextColor] = useState('#000000');
  const [form] = Form.useForm();
  const [addNoteButtonLoading, setAddNoteButtonLoading] = useState(false);
  const ocrVersion = useRef(0);
  useEffect(() => () => { ocrVersion.current++; }, []);

  const showModal = () => {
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
      .addBookNote(activeBookId, addBookNote.note, selectedColor, selectedTextColor)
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

  const onSelectColor = (color: Color) => {
    setSelectedColor(color.toHexString());
  };

  const onSelectTextColor = (color: Color) => {
    setSelectedTextColor(color.toHexString());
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
          initialValues={{ 
            [ADD_BOOK_NOTE_FIELD_NAMES.COLOR]: selectedColor, 
            [ADD_BOOK_NOTE_FIELD_NAMES.TEXT_COLOR]: selectedTextColor
          }}
        >
          <Paragraph>
            {publicQuote ? translate("This quote will be visible to other users.") : translate("Capture a quick note, tune the colors, or extract text from an uploaded image using OCR.")}
          </Paragraph>
          <Row>
            <Form.Item label={translate("Note color")} name={ADD_BOOK_NOTE_FIELD_NAMES.COLOR}>
              <ColorPicker onChangeComplete={onSelectColor} />
            </Form.Item>
            <Form.Item style={{ marginLeft: '30px' }} label={translate("Text color")} name="textColor">
              <ColorPicker onChangeComplete={onSelectTextColor} />
            </Form.Item>
            <UploadImage
              showUploadImage={false}
              fieldName={ADD_BOOK_NOTE_FIELD_NAMES.IMAGE}
              style={{ marginLeft: '50px' }}
              onChange={onSelectImage}
            />
          </Row>
          <Form.Item label={publicQuote ? translate("Quote") : translate("Note")} name={ADD_BOOK_NOTE_FIELD_NAMES.NOTE}>
            <TextArea
              onChange={() => { ocrVersion.current++; }}
              style={{
                backgroundColor: selectedColor,
                color: selectedTextColor,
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
