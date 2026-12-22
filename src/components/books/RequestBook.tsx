import { useEffect, useRef, useState } from 'react';
import { Button, Modal, Form, Input, Space, Typography, message, type InputRef } from 'antd';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { bookRequests, type RequestDetails } from 'api/bookRequests';
import { ROUT_PAGE_NAME } from 'common';
import { useAppSelector, userSelectors } from 'store';

export default function RequestBook() {
  const authenticated = useAppSelector(userSelectors.isAuthenticated);
  const navigate = useNavigate();
  const location = useLocation();
  const titleInput = useRef<InputRef>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [empty, setEmpty] = useState(false);

  function close() {
    if (location.state?.fromLibrary) navigate(-1);
    else navigate(ROUT_PAGE_NAME.ALL_BOOKS + location.search, { replace: true });
  }

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
    };
  }, []);

  async function submit(values: RequestDetails) {
    if (saving.current) return;
    const details = {
      title: values.title?.trim() || undefined,
      author: values.author?.trim() || undefined,
      isbn: values.isbn?.trim() || undefined,
    };
    if (!Object.values(details).some(Boolean)) {
      setEmpty(true);

      return;
    }

    saving.current = true;
    setBusy(true);
    try {
      await bookRequests.submit(details);
      if (!mounted.current) return;
      message.success(
        'Заявка отправлена. Когда книга появится в библиотеке, вам придёт уведомление.',
      );
      close();
    } catch {
      // The API interceptor displays the error. Keep the form for a retry.
    } finally {
      saving.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  if (!authenticated)
    return (
      <Navigate
        replace
        to={ROUT_PAGE_NAME.USER_LOGIN}
        state={{ returnTo: ROUT_PAGE_NAME.REQUEST_BOOK + location.search }}
      />
    );

  return (
    <Modal
      open
      centered
      title="Заявка на добавление книги"
      footer={null}
      width={560}
      closable={!busy}
      keyboard={!busy}
      maskClosable={!busy}
      afterOpenChange={(open) => open && titleInput.current?.focus()}
      onCancel={close}
    >
      <Typography.Paragraph>
        Укажите всё, что знаете о книге. Достаточно заполнить одно поле.
      </Typography.Paragraph>
      <Form
        disabled={busy}
        layout="vertical"
        onFinish={submit}
        onValuesChange={() => setEmpty(false)}
      >
        <Form.Item name="title" label="Название">
          <Input ref={titleInput} maxLength={100} />
        </Form.Item>
        <Form.Item name="author" label="Автор">
          <Input maxLength={200} />
        </Form.Item>
        <Form.Item name="isbn" label="ISBN" extra="ISBN-10 или ISBN-13">
          <Input maxLength={17} />
        </Form.Item>
        {empty && <p role="alert">Укажите название, автора или ISBN.</p>}
        <Space wrap>
          <Button type="primary" htmlType="submit" loading={busy}>
            Отправить заявку
          </Button>
          <Button disabled={busy} onClick={close}>
            Отмена
          </Button>
        </Space>
      </Form>
    </Modal>
  );
}
