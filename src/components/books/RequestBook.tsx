import React, { useRef, useState } from 'react';
import { Button, Card, Form, Input, Space, Typography, message } from 'antd';
import { Navigate, useNavigate } from 'react-router-dom';
import { bookRequests, type RequestDetails } from 'api/bookRequests';
import { ROUT_PAGE_NAME } from 'common';
import { useAppSelector, userSelectors } from 'store';

export default function RequestBook() {
  const authenticated = useAppSelector(userSelectors.isAuthenticated);
  const navigate = useNavigate();
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [empty, setEmpty] = useState(false);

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
      message.success(
        'Заявка отправлена. Когда книга появится в библиотеке, вам придёт уведомление.',
      );
      navigate(ROUT_PAGE_NAME.ALL_BOOKS);
    } catch {
      // The API interceptor displays the error. Keep the form for a retry.
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  if (!authenticated)
    return (
      <Navigate
        replace
        to={ROUT_PAGE_NAME.USER_LOGIN}
        state={{ returnTo: ROUT_PAGE_NAME.REQUEST_BOOK }}
      />
    );

  return (
    <Card style={{ maxWidth: 640 }}>
      <Typography.Title level={2}>Заявка на добавление книги</Typography.Title>
      <Typography.Paragraph>
        Укажите всё, что знаете о книге. Достаточно заполнить одно поле.
      </Typography.Paragraph>
      <Form layout="vertical" onFinish={submit} onValuesChange={() => setEmpty(false)}>
        <Form.Item name="title" label="Название">
          <Input maxLength={100} />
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
          <Button disabled={busy} onClick={() => navigate(ROUT_PAGE_NAME.ALL_BOOKS)}>
            Отмена
          </Button>
        </Space>
      </Form>
    </Card>
  );
}
