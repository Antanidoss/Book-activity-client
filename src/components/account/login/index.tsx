import { translate, useLanguage } from 'app/language';
import { Form, Input, Checkbox, Button, Card, Typography } from 'antd';
import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'antd/es/form/Form';
import { ROUT_PAGE_NAME } from 'common';
import { apiErrorKey, userApi } from 'api';
import { setCurrentUser, userSelectors, useAppDispatch, useAppSelector } from 'store';
import { FormErrorMessage } from 'commonComponents';
import { LOGIN_FIELD_NAMES } from './constants';

const { Paragraph, Title } = Typography;

const Login: React.FC = () => {
  useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo =
    typeof location.state?.returnTo === 'string' &&
    location.state.returnTo.startsWith('/') &&
    !location.state.returnTo.startsWith('//')
      ? location.state.returnTo
      : ROUT_PAGE_NAME.ALL_BOOKS;

  const [form] = useForm();

  const dispatch = useAppDispatch();

  const [loading, setLoading] = useState(false);
  const [formError, setFormError] = useState('');

  const isAuthenticated = useAppSelector(userSelectors.isAuthenticated);

  useEffect(() => {
    if (isAuthenticated) {
      void navigate(returnTo, { replace: true });
    }
  }, [isAuthenticated, navigate, returnTo]);

  type LoginDataType = {
    email: string;
    password: string;
    rememberMe: boolean;
  };

  const onFinish = (values: LoginDataType) => {
    setLoading(true);

    userApi
      .auth(values.email, values.password, values.rememberMe)
      .then((response) => {
        if (response.success) {
          dispatch(
            setCurrentUser({
              userName: response.result.userName,
              id: response.result.userId,
              avatarImage: response.result.avatarImage,
              roles: response.result.roles,
            }),
          );
          return navigate(returnTo, { replace: true });
        }

        setFormError(response.errorMessage);
        setLoading(false);
      })
      .catch((error) => {
        setFormError(apiErrorKey(error?.response?.data));
        setLoading(false);
      });
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0' }}>
      <Card className="page-card" style={{ width: '100%', maxWidth: 560, padding: 12 }}>
        <Title level={2} style={{ marginTop: 0, marginBottom: 8 }}>{translate("Welcome back")}
        </Title>
        <Paragraph style={{ marginBottom: 28 }}>
          {location.state?.registered ? translate("Account created. Sign in to continue.") : translate("Sign in to keep your shelves, notes, subscriptions, and reading statistics in sync.")}
        </Paragraph>

        <Form
          initialValues={{ [LOGIN_FIELD_NAMES.REMEMBER_ME]: true }}
          layout="vertical"
          onFinish={onFinish}
          form={form}
        >
          <FormErrorMessage errorMessage={formError} />

          <Form.Item
            label={translate("Email")}
            name="email"
            rules={[{ required: true, message: translate("Please input your email!") }]}
          >
            <Input type="email" size="large" />
          </Form.Item>

          <Form.Item
            label={translate("Password")}
            name="password"
            rules={[{ required: true, message: translate("Please input your password!") }]}
          >
            <Input.Password size="large" />
          </Form.Item>

          <Form.Item
            name={LOGIN_FIELD_NAMES.REMEMBER_ME}
            valuePropName="checked"
            style={{ marginBottom: 18 }}
          >
            <Checkbox>{translate("Remember me")}</Checkbox>
          </Form.Item>

          <Form.Item style={{ marginBottom: 12 }}>
            <Button
              type="primary"
              htmlType="submit"
              shape="round"
              loading={loading}
              block
              size="large"
            >{translate("Login")}
            </Button>
          </Form.Item>

          <Form.Item style={{ textAlign: 'center', marginBottom: 0 }}>
            <Link to={ROUT_PAGE_NAME.USER_REGISTRATION} state={{ returnTo }}>{translate("Create an account")}
            </Link>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};

export default Login;
