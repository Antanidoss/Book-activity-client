import { Button, Flex } from 'antd';
import { BookOutlined } from '@ant-design/icons';
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { userApi } from 'api';
import { ROUT_PAGE_NAME } from 'common';
import { getSessionGeneration, notifyOtherTabs, recheckSession } from '../../session';
import styles from '../../app/AppShell.module.css';

type Props = {
  initData: string;
  ended: boolean;
  onChecking: (busy: boolean) => void;
};

export default function TelegramWelcome({ initData, ended, onChecking }: Props) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [creating, setCreating] = useState(false);
  const [failed, setFailed] = useState(false);

  const create = async () => {
    if (creating) return;
    const generation = getSessionGeneration();
    setCreating(true);
    onChecking(true);
    setFailed(false);
    try {
      const result = await userApi.loginTelegram(initData, true);
      if (generation !== getSessionGeneration()) return;
      if (!result.linked) throw new Error();
      notifyOtherTabs();
      recheckSession();
    } catch {
      setFailed(true);
    } finally {
      setCreating(false);
      onChecking(false);
    }
  };

  return (
    <main className={styles.telegramWelcome}>
      <section className="page-card">
        <BookOutlined aria-hidden />
        <h1>{ended ? 'Сеанс завершён' : 'У вас уже есть аккаунт Book Activity?'}</h1>
        <p>
          {ended
            ? 'Заново откройте мини-приложение для входа через Telegram или войдите в свой аккаунт.'
            : 'Войдите в свой аккаунт, чтобы открыть свои книги и заметки. Новый профиль можно создать через Telegram без почты и пароля.'}
        </p>
        <Flex vertical gap={12}>
          <Button
            type="primary"
            size="large"
            disabled={creating}
            onClick={() =>
              navigate(ROUT_PAGE_NAME.USER_LOGIN, { state: { returnTo: pathname + search } })
            }
          >
            {ended ? 'Войти в свой аккаунт' : 'Да, войти в свой аккаунт'}
          </Button>
          {!ended && (
            <Button size="large" loading={creating} onClick={create}>
              Нет, создать через Telegram
            </Button>
          )}
        </Flex>
        {failed && (
          <p role="alert">Не удалось войти. Заново откройте мини-приложение и повторите попытку.</p>
        )}
      </section>
    </main>
  );
}
