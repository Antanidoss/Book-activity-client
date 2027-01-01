import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { Button, notification } from 'antd';
import { AppProviders } from './app/providers/AppProviders';
import { botUrl, initializeTelegram } from './telegram';

const coverCdn = import.meta.env.VITE_COVER_CDN_URL;
if (coverCdn) {
  const link = document.createElement('link');
  link.rel = 'preconnect';
  link.href = coverCdn;
  document.head.appendChild(link);
}

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);

notification.config({
  placement: 'topRight',
  duration: 3,
  maxCount: 4,
});

initializeTelegram().then(
  () =>
    root.render(
      <StrictMode>
        <AppProviders>
          <App />
        </AppProviders>
      </StrictMode>,
    ),
  () => {
    root.render(
      <p role="alert">
        Не удалось открыть Book Activity в Telegram.{' '}
        <Button href={botUrl + '?startapp'}>Открыть заново в Telegram</Button>
      </p>,
    );
  },
);
