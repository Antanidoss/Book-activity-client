import { translate, useLanguage } from 'app/language';
import { Typography } from 'antd';

const { Paragraph, Title } = Typography;

const AboutMe: React.FC<{ aboutMe?: string }> = ({ aboutMe }) => {
  useLanguage();
  if (!aboutMe) {
    return (
      <>
        <Title level={3} style={{ marginTop: 0 }}>{translate("About")}
        </Title>
        <Paragraph style={{ marginBottom: 0 }}>{translate("This reader has not written an introduction yet.")}
        </Paragraph>
      </>
    );
  }

  return (
    <>
      <Title level={3} style={{ marginTop: 0 }}>{translate("About")}
      </Title>
      <Paragraph style={{ marginBottom: 0, whiteSpace: 'pre-line' }}>{aboutMe}</Paragraph>
    </>
  );
};

export default AboutMe;
