import { translate } from 'app/language';
import { ColProps, Form, message, Upload } from 'antd';
import type { Rule } from 'antd/es/form';
import type {
  RcFile,
  UploadChangeParam,
  UploadFile,
  UploadListType,
} from 'antd/es/upload/interface';
import React, { useRef, useState } from 'react';
import { LoadingOutlined, PlusOutlined } from '@ant-design/icons';

export const UploadImage: React.FC<PropsType> = (props) => {
  const [loading, setLoading] = useState(false);
  const [imageUrl, setImageUrl] = useState('');
  const selectedFile = useRef<string>();

  const getBase64 = (callback: (url: string | ArrayBuffer | null) => void, img?: RcFile) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => callback(reader.result));
    reader.readAsDataURL(img as Blob);
  };

  const beforeUpload = (file: RcFile) => {
    const isJpgOrPng = file.type === 'image/jpeg' || file.type === 'image/png';

    if (!isJpgOrPng) {
      message.error(translate('You can only upload JPG/PNG file!'));
    } else {
      selectedFile.current = file.uid;
    }

    return isJpgOrPng || Upload.LIST_IGNORE;
  };

  const handleChange = (info: UploadChangeParam<UploadFile>) => {
    if (info.file.uid !== selectedFile.current) return;
    if (info.file.status === 'uploading') {
      setLoading(true);

      return;
    }

    if (info.file.status === 'done') {
      getBase64((url) => {
        if (info.file.uid !== selectedFile.current) return;
        setLoading(false);
        setImageUrl(url as string);
      }, info.file.originFileObj);
      props.onChange?.(info);
    }
  };

  const uploadButton = (
    <div>
      {React.createElement(loading ? LoadingOutlined : PlusOutlined)}
      <div style={{ marginTop: 8 }}>
        {props.uploadButtonTitle === undefined ? translate('Upload') : props.uploadButtonTitle}
      </div>
    </div>
  );

  return (
    <Form.Item
      label={props.fieldLabel}
      name={props.fieldName}
      rules={props.rules}
      style={props.style}
    >
      <Upload
        listType={props.uploadListType}
        maxCount={1}
        showUploadList={false}
        beforeUpload={beforeUpload}
        onChange={handleChange}
        customRequest={({ onSuccess }) => {
          setTimeout(() => {
            onSuccess?.('ok');
          }, 0);
        }}
      >
        {imageUrl && (props.showUploadImage === undefined || props.showUploadImage) ? (
          <img src={imageUrl} style={{ width: '100%' }} alt={translate('Uploaded preview')} />
        ) : (
          uploadButton
        )}
      </Upload>
    </Form.Item>
  );
};

export type PropsType = {
  uploadListType?: UploadListType;
  showUploadImage?: boolean;
  fieldName: string;
  fieldLabel?: string;
  rules?: Rule[];
  wrapperCol?: ColProps;
  uploadButtonTitle?: string;
  style?: React.CSSProperties;
  onChange?: (info: UploadChangeParam<UploadFile>) => void;
};
