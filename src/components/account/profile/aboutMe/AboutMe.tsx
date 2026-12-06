import { translate, useLanguage } from 'app/language';
import { Typography } from 'antd';

const { Paragraph, Title } = Typography;

const AboutMe: React.FC<{ aboutMe?: string; edit?: React.ReactNode }> = ({ aboutMe, edit }) => {
  useLanguage();
  if (!aboutMe) {
    return (
      <>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
          <Title level={3} style={{ marginTop: 0 }}>
            {translate('About')}
          </Title>
          {edit}
        </div>
        <Paragraph style={{ marginBottom: 0 }}>
          {translate('This reader has not written an introduction yet.')}
        </Paragraph>
      </>
    );
  }

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <Title level={3} style={{ marginTop: 0 }}>
          {translate('About')}
        </Title>
        {edit}
      </div>
      <Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-line' }}>{aboutMe}</Paragraph>
    </>
  );
};

export default AboutMe;
