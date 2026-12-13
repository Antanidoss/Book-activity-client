import React, { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { Button } from 'antd';
import { MoonOutlined, SunOutlined } from '@ant-design/icons';
import { useLanguage } from './language';

type Mode = 'light' | 'dark';
const storageKey = 'book-activity-theme';
const AppearanceContext = createContext({ mode: 'light' as Mode, toggle: () => {} });
export const useAppearance = () => useContext(AppearanceContext);

function readPreference(): Mode | null {
  try {
    const value = localStorage.getItem(storageKey);

    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreference] = useState(readPreference);
  const [system] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)'));
  const [systemDark, setSystemDark] = useState(Boolean(system?.matches));
  const mode = preference ?? (systemDark ? 'dark' : 'light');

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = mode;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', mode === 'dark' ? '#17212b' : '#102542');
  }, [mode]);

  useEffect(() => {
    const syncSystem = () => setSystemDark(Boolean(system?.matches));
    const syncPreference = (event: StorageEvent) => {
      if (event.key === storageKey || event.key === null) setPreference(readPreference());
    };

    system?.addEventListener('change', syncSystem);
    syncSystem();
    window.addEventListener('storage', syncPreference);

    return () => {
      system?.removeEventListener('change', syncSystem);
      window.removeEventListener('storage', syncPreference);
    };
  }, [system]);

  const toggle = () => {
    const next = mode === 'dark' ? 'light' : 'dark';
    setPreference(next);
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // The selection still applies to this tab.
    }
  };

  return (
    <AppearanceContext.Provider value={{ mode, toggle }}>{children}</AppearanceContext.Provider>
  );
}

export function ThemeButton() {
  const { language } = useLanguage();
  const { mode, toggle } = useAppearance();
  const label = language === 'ru' ? 'Тёмная тема' : 'Dark theme';

  return (
    <Button
      type="text"
      shape="circle"
      size="large"
      aria-label={label}
      title={label}
      aria-pressed={mode === 'dark'}
      icon={mode === 'dark' ? <SunOutlined /> : <MoonOutlined />}
      onClick={toggle}
    />
  );
}
