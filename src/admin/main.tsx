import React from 'react';
import ReactDOM from 'react-dom/client';
import { AppProviders } from 'app/providers/AppProviders';
import AdminApp from './AdminApp';
import '../styles/global.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <AppProviders>
      <AdminApp />
    </AppProviders>
  </React.StrictMode>,
);
