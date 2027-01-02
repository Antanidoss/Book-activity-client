import React, { useLayoutEffect } from 'react';
import { ConfigProvider, App as AntdApp, theme, type ThemeConfig } from 'antd';
import { Provider } from 'react-redux';
import { BrowserRouter } from 'react-router-dom';
import { ApolloProvider } from '@apollo/client';
import { store } from 'store/redux-store';
import { apolloClient } from 'query';
import { getTelegram } from '../../telegram';
import { LanguageProvider } from '../language';
import { AppearanceProvider, useAppearance } from '../appearance';
import ruRU from 'antd/locale/ru_RU';

const sharedTokens = { borderRadius: 18, fontFamily: "'Segoe UI', 'Trebuchet MS', sans-serif" };
const themes: Record<'light' | 'dark', ThemeConfig> = {
  light: {
    algorithm: theme.defaultAlgorithm,
    token: {
      ...sharedTokens,
      colorPrimary: '#1f6feb',
      colorSuccess: '#2da44e',
      colorWarning: '#d97706',
      colorInfo: '#1f6feb',
      colorText: '#102542',
      colorTextSecondary: '#5b6b81',
      colorBgBase: '#f4efe6',
      colorBgContainer: '#fffdf8',
    },
  },
  dark: {
    algorithm: theme.darkAlgorithm,
    token: {
      ...sharedTokens,
      colorPrimary: '#72bdf2',
      colorInfo: '#72bdf2',
      colorLink: '#72bdf2',
      colorTextBase: '#edf3f8',
      colorText: '#edf3f8',
      colorTextSecondary: '#adbdcc',
      colorTextDescription: '#adbdcc',
      colorTextPlaceholder: '#95a9ba',
      colorBgBase: '#17212b',
      colorBgLayout: '#17212b',
      colorBgContainer: '#202d3a',
      colorBgElevated: '#293948',
      colorBorder: '#506476',
      colorBorderSecondary: '#354657',
    },
    components: { Button: { primaryColor: '#102131' } },
  },
};

type Props = {
  children: React.ReactNode;
};

const LocalizedApp: React.FC<Props> = ({ children }) => {
  const { mode } = useAppearance();

  useLayoutEffect(() => {
    ConfigProvider.config({ theme: themes[mode] });
  }, [mode]);

  return (
    // Mark the new Telegram history entry before a lazy route finishes loading.
    <BrowserRouter useTransitions={getTelegram() ? false : undefined}>
      <Provider store={store}>
        <ApolloProvider client={apolloClient}>
          <ConfigProvider
            locale={ruRU}
            modal={{ closable: { 'aria-label': 'Закрыть' } }}
            drawer={{ closable: { 'aria-label': 'Закрыть' } }}
            theme={themes[mode]}
          >
            <AntdApp>{children}</AntdApp>
          </ConfigProvider>
        </ApolloProvider>
      </Provider>
    </BrowserRouter>
  );
};

export const AppProviders: React.FC<Props> = ({ children }) => (
  <LanguageProvider>
    <AppearanceProvider>
      <LocalizedApp>{children}</LocalizedApp>
    </AppearanceProvider>
  </LanguageProvider>
);
