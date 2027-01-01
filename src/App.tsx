import { lazy, Suspense, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getTelegram } from './telegram';
import { AppShell } from './app/AppShell';

const TelegramBrowser = lazy(() => import('./components/account/TelegramBrowser'));

const App = () => {
  const navigate = useNavigate();
  const { pathname, key } = useLocation();

  useEffect(() => {
    const button = getTelegram()?.BackButton;
    if (!button) return;

    const canGoBack = window.history.state?.idx > 0;
    if (!canGoBack && pathname === '/books') {
      button.hide();

      return;
    }

    const back = () => {
      if (canGoBack) navigate(-1);
      else navigate('/books', { replace: true });
    };

    button.onClick(back);
    button.show();

    return () => {
      button.offClick(back);
      button.hide();
    };
  }, [navigate, pathname, key]);

  if (pathname === '/telegram')
    return (
      <Suspense fallback={null}>
        <TelegramBrowser />
      </Suspense>
    );

  return <AppShell />;
};

export default App;
